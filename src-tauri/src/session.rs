use std::fs;
use std::path::PathBuf;
use std::sync::RwLock;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::core::SessionSnapshot;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct PersistedData {
    pub session: SessionSnapshot,
    pub cached_user_json: String,
    pub last_identifier: String,
    pub pending_pkce_verifier: String,
    pub viewer_id: String,
}

#[cfg(target_os = "windows")]
mod dpapi {
    use base64::Engine;
    use std::ptr;

    #[repr(C)]
    struct DataBlob {
        cb_data: u32,
        pb_data: *mut u8,
    }

    const CRYPTPROTECT_UI_FORBIDDEN: u32 = 0x1;
    const PREFIX: &str = "dpapi:v1:";

    #[link(name = "crypt32")]
    extern "system" {
        fn CryptProtectData(
            p_data_in: *const DataBlob,
            sz_data_descr: *const u16,
            p_optional_entropy: *const DataBlob,
            pv_reserved: *mut core::ffi::c_void,
            p_prompt_struct: *mut core::ffi::c_void,
            dw_flags: u32,
            p_data_out: *mut DataBlob,
        ) -> i32;

        fn CryptUnprotectData(
            p_data_in: *const DataBlob,
            ppsz_data_descr: *mut *mut u16,
            p_optional_entropy: *const DataBlob,
            pv_reserved: *mut core::ffi::c_void,
            p_prompt_struct: *mut core::ffi::c_void,
            dw_flags: u32,
            p_data_out: *mut DataBlob,
        ) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn LocalFree(h_mem: *mut core::ffi::c_void) -> *mut core::ffi::c_void;
    }

    pub fn protect(plaintext: &str) -> String {
        if plaintext.is_empty() {
            return String::new();
        }
        let mut bytes = plaintext.as_bytes().to_vec();
        let in_blob = DataBlob {
            cb_data: bytes.len() as u32,
            pb_data: bytes.as_mut_ptr(),
        };
        let mut out_blob = DataBlob {
            cb_data: 0,
            pb_data: ptr::null_mut(),
        };
        let ok = unsafe {
            CryptProtectData(
                &in_blob,
                ptr::null(),
                ptr::null(),
                ptr::null_mut(),
                ptr::null_mut(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out_blob,
            )
        };
        if ok == 0 || out_blob.pb_data.is_null() {
            return String::new();
        }
        let cipher = unsafe {
            std::slice::from_raw_parts(out_blob.pb_data, out_blob.cb_data as usize).to_vec()
        };
        unsafe {
            LocalFree(out_blob.pb_data as *mut core::ffi::c_void);
        }
        format!(
            "{PREFIX}{}",
            base64::engine::general_purpose::STANDARD.encode(cipher)
        )
    }

    pub fn unprotect(stored: &str) -> (String, bool) {
        if stored.is_empty() {
            return (String::new(), false);
        }
        let Some(b64) = stored.strip_prefix(PREFIX) else {
            // Legacy plaintext entry; mark for re-encryption on save
            return (stored.to_string(), true);
        };
        let Ok(mut cipher) = base64::engine::general_purpose::STANDARD.decode(b64) else {
            return (String::new(), false);
        };
        let in_blob = DataBlob {
            cb_data: cipher.len() as u32,
            pb_data: cipher.as_mut_ptr(),
        };
        let mut out_blob = DataBlob {
            cb_data: 0,
            pb_data: ptr::null_mut(),
        };
        let ok = unsafe {
            CryptUnprotectData(
                &in_blob,
                ptr::null_mut(),
                ptr::null(),
                ptr::null_mut(),
                ptr::null_mut(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out_blob,
            )
        };
        if ok == 0 || out_blob.pb_data.is_null() {
            return (String::new(), false);
        }
        let plain = unsafe {
            let slice = std::slice::from_raw_parts(out_blob.pb_data, out_blob.cb_data as usize);
            String::from_utf8(slice.to_vec()).unwrap_or_default()
        };
        unsafe {
            LocalFree(out_blob.pb_data as *mut core::ffi::c_void);
        }
        (plain, false)
    }
}

#[cfg(not(target_os = "windows"))]
mod dpapi {
    pub fn protect(plaintext: &str) -> String {
        plaintext.to_string()
    }
    pub fn unprotect(stored: &str) -> (String, bool) {
        (stored.to_string(), false)
    }
}

pub struct SessionStore {
    path: PathBuf,
    data: RwLock<PersistedData>,
}

impl SessionStore {
    pub fn new() -> Self {
        let base_dir = dirs::data_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("IndoF1");
        let _ = fs::create_dir_all(&base_dir);
        let path = base_dir.join("session.json");

        let mut loaded: PersistedData = fs::read_to_string(&path)
            .ok()
            .and_then(|raw| serde_json::from_str(&raw).ok())
            .unwrap_or_default();

        // Decrypt DPAPI-protected secrets into memory; migrate any legacy plaintext automatically
        let (sess_cookie, mig1) = dpapi::unprotect(&loaded.session.session_cookie);
        let (csrf_tok, mig2) = dpapi::unprotect(&loaded.session.csrf_token);
        let (reg_tok, mig3) = dpapi::unprotect(&loaded.session.app_reg_token);
        let (pkce, mig4) = dpapi::unprotect(&loaded.pending_pkce_verifier);
        loaded.session.session_cookie = sess_cookie;
        loaded.session.csrf_token = csrf_tok;
        loaded.session.app_reg_token = reg_tok;
        loaded.pending_pkce_verifier = pkce;

        let mut needs_flush = mig1 || mig2 || mig3 || mig4;
        if loaded.viewer_id.trim().is_empty() {
            let short = Uuid::new_v4().to_string().replace('-', "");
            loaded.viewer_id = format!("win_{}", &short[..16]);
            needs_flush = true;
        }

        let store = Self {
            path,
            data: RwLock::new(loaded),
        };
        if needs_flush {
            store.flush();
        }
        store
    }

    fn flush(&self) {
        if let Ok(guard) = self.data.read() {
            let mut to_disk = guard.clone();
            to_disk.session.session_cookie = dpapi::protect(&to_disk.session.session_cookie);
            to_disk.session.csrf_token = dpapi::protect(&to_disk.session.csrf_token);
            to_disk.session.app_reg_token = dpapi::protect(&to_disk.session.app_reg_token);
            to_disk.pending_pkce_verifier = dpapi::protect(&to_disk.pending_pkce_verifier);

            if let Ok(text) = serde_json::to_string_pretty(&to_disk) {
                let _ = fs::write(&self.path, text);
            }
        }
    }

    pub fn load_session(&self) -> SessionSnapshot {
        self.data
            .read()
            .map(|d| d.session.clone())
            .unwrap_or_default()
    }

    pub fn save_session(&self, snapshot: SessionSnapshot) {
        if let Ok(mut d) = self.data.write() {
            d.session = snapshot;
        }
        self.flush();
    }

    pub fn clear_session(&self) {
        if let Ok(mut d) = self.data.write() {
            d.session = SessionSnapshot::default();
            d.cached_user_json.clear();
        }
        self.flush();
    }

    pub fn save_cached_user_json(&self, user_json: String) {
        if let Ok(mut d) = self.data.write() {
            d.cached_user_json = user_json;
        }
        self.flush();
    }

    pub fn load_cached_user_json(&self) -> String {
        self.data
            .read()
            .map(|d| d.cached_user_json.clone())
            .unwrap_or_default()
    }

    pub fn save_last_identifier(&self, identifier: &str) {
        let clean = identifier.trim();
        if clean.is_empty() {
            return;
        }
        if let Ok(mut d) = self.data.write() {
            d.last_identifier = clean.to_string();
        }
        self.flush();
    }

    pub fn load_last_identifier(&self) -> String {
        self.data
            .read()
            .map(|d| d.last_identifier.clone())
            .unwrap_or_default()
    }

    pub fn save_pending_pkce_verifier(&self, verifier: String) {
        if let Ok(mut d) = self.data.write() {
            d.pending_pkce_verifier = verifier;
        }
        self.flush();
    }

    pub fn consume_pending_pkce_verifier(&self) -> String {
        let out = self
            .data
            .write()
            .map(|mut d| std::mem::take(&mut d.pending_pkce_verifier))
            .unwrap_or_default();
        self.flush();
        out
    }

    pub fn viewer_id(&self) -> String {
        self.data
            .read()
            .map(|d| d.viewer_id.clone())
            .unwrap_or_else(|_| "win_default".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dpapi_encrypts_and_decrypts_session_tokens() {
        let secret = "indof1_secret_session_token_12345";
        let protected = dpapi::protect(secret);
        #[cfg(target_os = "windows")]
        {
            assert!(protected.starts_with("dpapi:v1:"));
            assert!(!protected.contains(secret));
        }
        let (plain, migrated) = dpapi::unprotect(&protected);
        assert_eq!(plain, secret);
        assert!(!migrated);

        // Legacy plaintext is still readable and flagged for migration
        let (legacy_plain, legacy_migrated) = dpapi::unprotect("legacy_raw_cookie");
        assert_eq!(legacy_plain, "legacy_raw_cookie");
        #[cfg(target_os = "windows")]
        assert!(legacy_migrated);
    }
}
