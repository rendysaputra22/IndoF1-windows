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

        if loaded.viewer_id.trim().is_empty() {
            let short = Uuid::new_v4().to_string().replace('-', "");
            loaded.viewer_id = format!("win_{}", &short[..16]);
            let store = Self {
                path,
                data: RwLock::new(loaded),
            };
            store.flush();
            return store;
        }

        Self {
            path,
            data: RwLock::new(loaded),
        }
    }

    fn flush(&self) {
        if let Ok(guard) = self.data.read() {
            if let Ok(text) = serde_json::to_string_pretty(&*guard) {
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
