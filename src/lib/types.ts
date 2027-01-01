export type AppTab = "HOME" | "LIVE" | "REPLAYS" | "STATS" | "SCHEDULE";

export const APP_TABS: { key: AppTab; label: string }[] = [
  { key: "HOME", label: "Home" },
  { key: "LIVE", label: "Live" },
  { key: "REPLAYS", label: "Replays" },
  { key: "STATS", label: "Stats" },
  { key: "SCHEDULE", label: "Schedule" },
];

export type LiveStreamChoice = "NORMAL" | "F1TV";

export type BroadcastSignalState = "LIVE" | "SIGNAL_ONLINE" | "REPLAY_AVAILABLE" | "OFFLINE";

export interface F1TeamOption {
  key: string;
  name: string;
  shortCode: string;
  colorHex: string;
}

export const F1_TEAMS_LIST: F1TeamOption[] = [
  { key: "ferrari", name: "Ferrari", shortCode: "FER", colorHex: "#E10600" },
  { key: "redbull", name: "Red Bull Racing", shortCode: "RBR", colorHex: "#3671C6" },
  { key: "mercedes", name: "Mercedes", shortCode: "MER", colorHex: "#27F4D2" },
  { key: "mclaren", name: "McLaren", shortCode: "MCL", colorHex: "#FF8000" },
  { key: "astonmartin", name: "Aston Martin", shortCode: "AMR", colorHex: "#229971" },
  { key: "alpine", name: "Alpine", shortCode: "ALP", colorHex: "#FF87BC" },
  { key: "williams", name: "Williams", shortCode: "WIL", colorHex: "#64C4FF" },
  { key: "rb", name: "Racing Bulls", shortCode: "VCARB", colorHex: "#6692FF" },
  { key: "audi", name: "Audi", shortCode: "AUDI", colorHex: "#F50537" },
  { key: "haas", name: "Haas", shortCode: "HAAS", colorHex: "#B6BABD" },
  { key: "cadillac", name: "Cadillac", shortCode: "CAD", colorHex: "#D4AF37" },
];

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  favorite_team?: string;
  favorite_team_name?: string;
  favorite_team_short?: string;
  favorite_team_color?: string;
  created_at?: string;
  is_admin?: boolean;
  is_premium?: boolean;
  is_banned?: boolean;
  last_login_at?: string;
  last_seen_at?: string;
  last_ip?: string;
  login_count?: number;
  email_verified?: boolean;
  has_google?: boolean;
  avatar_url?: string;
  bio?: string;
  is_chat_muted?: boolean;
  chat_mute_reason?: string;
  chat_mute_remaining_sec?: number;
}

export interface PublicUser {
  id: number;
  username: string;
  bio?: string;
  avatar_url?: string;
  favorite_team?: string;
  favorite_team_name?: string;
  favorite_team_short?: string;
  favorite_team_color?: string;
  created_at?: string;
  is_admin?: boolean;
  is_premium?: boolean;
  online?: boolean;
  friendship?: string;
  unread_count?: number;
  last_message?: string;
  last_message_sender_id?: number | null;
  last_message_at?: string;
}

export interface AuthProvidersResponse {
  ok?: boolean;
  google?: boolean;
  email_otp?: boolean;
  password_reset?: boolean;
}

export interface Announcement {
  enabled?: boolean;
  tone?: string;
  badge?: string;
  title?: string;
  message?: string;
  link_label?: string;
  link_url?: string;
  dismissible?: boolean;
  updated_at?: string;
}

export interface DirectStream {
  url?: string;
  mp4?: string;
  proxy_url?: string;
  origin?: string;
  provider?: string;
  type?: string;
  thumbnail?: string;
  title?: string;
  embed?: string;
}

export interface LiveFeed {
  online?: boolean;
  page?: string | null;
  stream?: string | null;
  proxy_url?: string | null;
}

export interface RaceDayRaceInfo {
  gp_name?: string;
  round?: number;
  year?: number;
  location?: string;
  session_key?: string;
  date?: string;
}

export interface RaceDayInfo {
  is_race_day?: boolean;
  active_race_live?: boolean;
  forced?: boolean;
  race?: RaceDayRaceInfo | null;
  next_race?: RaceDayRaceInfo | null;
}

export interface LiveSessionState {
  active_session?: RaceDayRaceInfo | null;
  next_session?: RaceDayRaceInfo | null;
  race_day?: RaceDayInfo | null;
  checked_at?: string;
}

export interface F1TvInfo {
  configured?: boolean;
  online?: boolean;
  mode?: string;
  available?: boolean;
  vpn_ready?: boolean;
  stream_url?: string;
  title?: string;
  is_race_day?: boolean;
  active_race_live?: boolean;
  race_day_forced?: boolean;
  race?: RaceDayRaceInfo | null;
  next_race?: RaceDayRaceInfo | null;
  auto_switch?: boolean;
  buffer_ready?: boolean;
  buffered_runway_sec?: number;
  buffered_segments?: number;
  server_delay_sec?: number;
}

export interface SimulcastClock {
  replay_key?: string;
  duration_seconds?: number;
  position_seconds?: number;
  server_now?: number;
  started_at?: number;
  looping?: boolean;
}

export interface ReplayPlayerOption {
  index: number;
  label: string;
  session?: string;
  provider?: string;
  url?: string;
}

export interface ReplaySessionOption {
  key: string;
  name: string;
}

export interface ReplayDetail {
  ok?: boolean;
  year?: number;
  round?: number;
  session?: string;
  player?: number;
  player_label?: string;
  name?: string;
  location?: string;
  meta?: string;
  date?: string;
  image?: string;
  source?: string;
  error?: string | null;
  duration_seconds?: number;
  players?: Array<ReplayPlayerOption | number>;
  sessions?: Array<ReplaySessionOption | string>;
  direct?: DirectStream | null;
}

export interface AutoBroadcastResponse {
  ok?: boolean;
  mode?: string;
  reason?: string | null;
  error?: string | null;
  year?: number;
  checked_at?: string;
  server_now?: number;
  live_viewers?: number;
  live?: LiveFeed | null;
  f1tv?: F1TvInfo | null;
  live_session?: LiveSessionState | null;
  replay?: ReplayDetail | null;
  simulcast?: SimulcastClock | null;
}

export interface ResolvedLiveStream {
  url: string;
  isLive: boolean;
  isSimulcast: boolean;
  isF1Tv: boolean;
  isRaceDay: boolean;
  title: string;
  subtitle: string;
  activeReplay: ReplayDetail | null;
}

export interface ActiveReplayTarget {
  year: number;
  round: number;
  session: string;
  player: number;
  title: string;
}

export interface ReplayRoundItem {
  year: number;
  round: number;
  name: string;
  location?: string;
  date?: string;
  image?: string;
  session?: string;
  sessions?: string[];
  cancelled?: boolean;
}

export interface ScheduleNextEvent {
  name: string;
  circuit?: string;
  date?: string;
  target_utc?: string;
  target_wib?: string;
}

export interface ScheduleEventItem {
  index: number;
  round?: number | null;
  name: string;
  circuit?: string;
  date?: string;
  type?: string;
  has_sprint?: boolean;
  sessions?: string[];
}

export interface ScheduleResponse {
  ok?: boolean;
  next_event?: ScheduleNextEvent | null;
  events?: ScheduleEventItem[];
}

export interface DriverStanding {
  rank: number;
  driver_id: number;
  code?: string;
  name?: string;
  full_name?: string;
  number?: string;
  team?: string;
  team_color?: string;
  team_logo?: string;
  portrait?: string;
  car_image?: string;
  points: number;
  gap: number;
  wins: number;
  poles: number;
  rookie?: boolean;
}

export interface ConstructorDriverMini {
  code?: string;
  name?: string;
  full_name?: string;
  number?: string;
  points: number;
  portrait?: string;
}

export interface ConstructorStanding {
  rank: number;
  constructor_id: number;
  name: string;
  color?: string;
  logo?: string;
  car_image?: string;
  points: number;
  gap: number;
  wins: number;
  podiums: number;
  poles: number;
  dnfs: number;
  drivers?: ConstructorDriverMini[];
}

export interface RaceResultItem {
  round: number;
  name: string;
  short_name?: string;
  city?: string;
  country?: string;
  date?: string;
  flag?: string;
  winner?: string;
  winner_logo?: string;
  pole?: string;
  pole_logo?: string;
  sprint_winner?: string;
}

export interface StatsResponse {
  ok?: boolean;
  year: number;
  years?: number[];
  drivers?: DriverStanding[];
  constructors?: ConstructorStanding[];
  results?: RaceResultItem[];
}

export interface NewsItem {
  id?: string;
  title: string;
  category?: string;
  image?: string;
  time?: string;
  source?: string;
  url: string;
}

export interface NewsArticleDetail {
  title?: string;
  title_id?: string;
  published_wib?: string;
  category?: string;
  image?: string;
  url?: string;
  source?: string;
  paragraphs?: string[];
  paragraphs_id?: string[];
  translated?: boolean;
}

export interface ChatReplyRef {
  id: number;
  nickname: string;
  message: string;
  team_color?: string;
}

export interface ChatStickerRef {
  id: string;
  pack?: string;
  label?: string;
  url: string;
}

export interface ChatStickerPack {
  id: string;
  name: string;
  color: string;
  count?: number;
  items: ChatStickerRef[];
}

export interface ChatStickersResponse {
  ok?: boolean;
  cooldown_seconds?: number;
  packs?: ChatStickerPack[];
}

export interface ImsaNextRace {
  name?: string;
  circuit?: string;
  country?: string;
  date_label?: string;
  target_iso?: string;
  target_epoch?: number;
  remaining_seconds?: number;
}

export interface ImsaStatusResponse {
  ok?: boolean;
  configured?: boolean;
  online?: boolean;
  available?: boolean;
  stream_url?: string;
  youtube_url?: string;
  next_race?: ImsaNextRace;
  error?: string;
}

export interface ChatMessage {
  id: number;
  channel?: string;
  user_id?: number | null;
  nickname: string;
  message: string;
  reply_to?: ChatReplyRef | null;
  sticker?: ChatStickerRef | null;
  mode?: string;
  created_at?: string;
  time_wib?: string;
  verified?: boolean;
  is_admin?: boolean;
  is_premium?: boolean;
  avatar_url?: string;
  team_key?: string;
  team_name?: string;
  team_short?: string;
  team_color?: string;
}

export interface DrsZone {
  zone: number;
  points: number[][];
}

export interface TrackGeometry {
  points?: number[][];
  start?: number[];
  drs_zones?: DrsZone[];
}

export interface SafetyCarPosition {
  x: number;
  y: number;
  phase?: string;
  label?: string;
  alpha?: number;
}

export interface WeatherSnapshot {
  air_temp?: number;
  track_temp?: number;
  humidity?: number;
  wind_speed?: number;
  wind_direction?: number;
  rain_state?: string;
  track_condition?: string;
}

export interface TrackStatusBadge {
  code?: string;
  label?: string;
}

export interface TrackingDriverMeta {
  number?: string;
  tla?: string;
  full_name?: string;
  team?: string;
  color?: string;
  headshot?: string;
}

export interface TeamRadioItem {
  key: string;
  driver?: string;
  tla?: string;
  team?: string;
  color?: string;
  lap?: number;
  offset?: number;
  url?: string;
  text?: string;
  text_id?: string;
  sentiment?: string;
}

export interface TrackingSessionResponse {
  ok?: boolean;
  available?: boolean;
  source?: string;
  session_key?: string;
  session_name?: string;
  gp_name?: string;
  location?: string;
  year?: number;
  total_laps?: number;
  race_duration_seconds?: number;
  auto_intro_seconds?: number;
  saved_intro_seconds?: number | null;
  live_delay_seconds?: number;
  track?: TrackGeometry | null;
  drivers?: Record<string, TrackingDriverMeta>;
  team_radio?: TeamRadioItem[];
}

export interface TrackingFrame {
  offset: number;
  drivers: Record<string, number[]>;
  safety_car?: SafetyCarPosition | null;
}

export interface LeaderboardEntry {
  pos: number;
  number?: string;
  tla?: string;
  team?: string;
  color?: string;
  gap?: string;
  interval?: string;
  lap?: number;
  last_lap?: string;
  in_pit?: boolean;
  is_out?: boolean;
  tyre?: string;
  tyre_short?: string;
  tyre_color?: string;
  tyre_life?: number;
  tyre_health?: number | null;
  tyre_health_color?: string | null;
  s1?: number | null;
  s2?: number | null;
  s3?: number | null;
  s1_status?: string;
  s2_status?: string;
  s3_status?: string;
}

export interface TrackFlag {
  code?: string;
  label?: string;
}

export interface RaceControlEntry {
  category?: string;
  date?: string;
  flag?: string;
  lap?: number | null;
  message?: string;
  tag?: string;
  severity?: string;
}

export interface TrackingWindowResponse {
  ok?: boolean;
  current_lap?: number;
  flag?: TrackFlag | null;
  track_status?: TrackStatusBadge | null;
  weather?: WeatherSnapshot | null;
  frames?: TrackingFrame[];
  leaderboard?: LeaderboardEntry[];
  race_control?: RaceControlEntry[];
}

// Independent F1 Pit-Wall Live Timing (/api/f1/timing/*)

export interface F1SectorHolder {
  time_s?: number | null;
  holders?: string[];
}

export interface F1SectorDriverRow {
  code: string;
  number?: string;
  team?: string;
  color?: string;
  lap?: number;
  sector1_s?: number | null;
  sector2_s?: number | null;
  sector3_s?: number | null;
  sector1_status?: string;
  sector2_status?: string;
  sector3_status?: string;
  best_lap_fmt?: string;
  theoretical_best_fmt?: string;
}

export interface F1SectorsResponse {
  ok?: boolean;
  session_best_holders?: Record<string, F1SectorHolder>;
  drivers?: F1SectorDriverRow[];
}

export interface F1TyreStint {
  stint_number?: number;
  compound?: string;
  short?: string;
  color?: string;
  lap_start?: number;
  lap_end?: number;
  laps_in_stint?: number;
}

export interface F1BayesianHealth {
  compound?: string;
  laps_on_tyre?: number;
  health?: number;
  health_color?: string;
  predicted_drop_next_5?: number;
  cliff_lap?: number | null;
}

export interface F1TyreDriverRow {
  code: string;
  number?: string;
  team?: string;
  color?: string;
  pit_stops_count?: number;
  stints?: F1TyreStint[];
  bayesian_health?: F1BayesianHealth | null;
}

export interface F1TyresModelInfo {
  track_abrasion?: number;
  track_type?: string;
}

export interface F1TyresResponse {
  ok?: boolean;
  track_condition?: string;
  model?: F1TyresModelInfo | null;
  drivers?: F1TyreDriverRow[];
}

export interface F1TelemetrySample {
  t?: number;
  offset?: number;
  speed?: number;
  rpm?: number;
  gear?: number;
  throttle?: number;
  brake?: number;
  drs?: number;
  drs_active?: boolean;
}

export interface F1DriverTelemetryTrace {
  code?: string;
  max_speed?: number;
  sample_count?: number;
  window_start?: number;
  window_end?: number;
  samples?: F1TelemetrySample[];
}

export interface F1TelemetryResponse {
  ok?: boolean;
  drivers?: Record<string, F1DriverTelemetryTrace>;
}

export interface F1LiveWdcRow {
  rank: number;
  code: string;
  team?: string;
  color?: string;
  race_points?: number;
  total_points?: number;
}

export interface F1LiveWccRow {
  rank: number;
  team: string;
  color?: string;
  race_points?: number;
  total_points?: number;
}

export interface F1LiveStandingsResponse {
  ok?: boolean;
  drivers?: F1LiveWdcRow[];
  constructors?: F1LiveWccRow[];
}

export interface F1RaceControlFullResponse {
  ok?: boolean;
  messages?: RaceControlEntry[];
}

export interface FriendsSummaryResponse {
  ok?: boolean;
  friends?: PublicUser[];
  incoming?: PublicUser[];
  outgoing?: PublicUser[];
  unread_dm_total?: number;
  pending_incoming_count?: number;
}

export interface DmMessage {
  id: number;
  sender_id: number;
  receiver_id: number;
  message: string;
  created_at?: string;
}

export interface AdminStatsResponse {
  ok?: boolean;
  total_users?: number;
  new_24h?: number;
  new_7d?: number;
  online_now?: number;
  active_24h?: number;
  logins_24h?: number;
  failed_logins_24h?: number;
  chats_24h?: number;
  banned?: number;
}

export interface AdminActivityItem {
  id: number;
  user_id?: number | null;
  username?: string;
  event?: string;
  detail?: string;
  ip?: string;
  created_at?: string;
}

export interface TeamPredictionRankItem {
  rank: number;
  team_key: string;
  team_name: string;
  team_short?: string;
  team_color?: string;
  votes: number;
  pct: number;
}

export interface WatchTimeRankItem {
  rank: number;
  user_id: number;
  username: string;
  avatar_url?: string;
  is_admin?: boolean;
  is_premium?: boolean;
  team_short?: string;
  team_color?: string;
  watch_seconds: number;
}

export interface LeaderboardResponse {
  ok?: boolean;
  race_key?: string;
  race_name?: string;
  is_race_day?: boolean;
  can_predict?: boolean;
  predictions_locked?: boolean;
  lock_reason?: string;
  total_predictions?: number;
  my_team_pick?: string;
  my_watch_seconds?: number;
  team_leaderboard?: TeamPredictionRankItem[];
  watch_leaderboard?: WatchTimeRankItem[];
}

export function deriveBroadcastSignal(auto: AutoBroadcastResponse | null): BroadcastSignalState {
  if (!auto) return "OFFLINE";
  if (
    auto.mode === "live" ||
    auto.f1tv?.active_race_live === true ||
    (auto.f1tv?.is_race_day === true && auto.f1tv?.available === true)
  ) {
    return "LIVE";
  }
  if (auto.replay) return "REPLAY_AVAILABLE";
  if (auto.f1tv?.available === true) return "SIGNAL_ONLINE";
  return "OFFLINE";
}

export function parseHexColor(hex?: string | null, fallback = "#E10600"): string {
  const clean = (hex || "").trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(clean) || /^[0-9a-fA-F]{8}$/.test(clean)) {
    return `#${clean}`;
  }
  return fallback;
}

export function formatWatchDuration(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return "0m";
  if (totalSeconds < 60) return `${Math.floor(totalSeconds)}d`;
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  return hours > 0 ? `${hours}j ${mins}m` : `${mins}m`;
}

export function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "00:00";
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function normalizePlayerOption(item: ReplayPlayerOption | number): ReplayPlayerOption {
  if (typeof item === "number") {
    return { index: item, label: `Player ${item}` };
  }
  return {
    ...item,
    index: item.index || 1,
    label: item.label?.trim() ? item.label : `Player ${item.index || 1}`,
  };
}

export function normalizeSessionOption(item: ReplaySessionOption | string): ReplaySessionOption {
  if (typeof item === "string") {
    return { key: item.toLowerCase().replace(/\s+/g, "_"), name: item };
  }
  const safeKey = item.key?.trim() || (item.name || "race").toLowerCase().replace(/\s+/g, "_");
  return { key: safeKey, name: item.name?.trim() || safeKey };
}

// ---- MotoGP Live Stream, Replays & PulseLive Telemetry ----

export type MotoGpStreamChoice = "REPLAY" | "LIVE_TV";

export interface ActiveMotoGpReplayTarget {
  year: number;
  round: number;
  session: string;
  player: number;
  title: string;
}

export interface MotoGpVariant {
  id: string;
  resolution?: string;
  bandwidth?: number;
  frame_rate?: string;
}

export interface MotoGpStatusInfo {
  configured?: boolean;
  online?: boolean;
  ready?: boolean;
  available?: boolean;
  mode?: string;
  title?: string;
  stream_url?: string;
  embed_url?: string;
  variants?: MotoGpVariant[];
  buffered_runway_sec?: number;
  server_delay_sec?: number;
  cache_hit_rate_pct?: number | null;
  checked_at?: string;
}

export interface MotoGpLiveHead {
  category?: string;
  circuit_name?: string;
  event_name?: string;
  event_shortname?: string;
  session_name?: string;
  session_shortname?: string;
  session_status?: string;
  remaining?: string;
  date?: string;
}

export interface MotoGpCircuitInfo {
  name?: string;
  country?: string;
  iso_code?: string;
  length_meters?: number;
  left_corners?: number;
  right_corners?: number;
}

export interface MotoGpTrackRiderPin {
  pos?: number;
  number?: string;
  short?: string;
  color?: string;
  text_color?: string;
  x: number;
  y: number;
  on_pit?: boolean;
}

export interface MotoGpTrackGeometry {
  points?: number[][];
  sector_indices?: number[];
  real_osm?: boolean;
  track_name?: string;
  length_m?: number;
}

export interface MotoGpTimingRow {
  pos: number;
  order?: number;
  number?: string;
  short?: string;
  name?: string;
  team?: string;
  bike?: string;
  nation?: string;
  gap_first?: string;
  gap_prev?: string;
  lap_time?: string;
  last_lap_time?: string;
  num_lap?: number;
  on_pit?: boolean;
  status?: string;
  tyre?: string;
  color?: string;
  sectors?: Record<string, string>;
}

export interface MotoGpLiveTimingResponse {
  ok?: boolean;
  head?: MotoGpLiveHead;
  circuit?: MotoGpCircuitInfo;
  track?: MotoGpTrackGeometry;
  rows?: MotoGpTimingRow[];
  updated_at?: string;
}

export interface MotoGpCalendarEvent {
  round: number;
  id: string;
  name?: string;
  shortname?: string;
  circuit?: string;
  country?: string;
  date_start?: string;
  date_end?: string;
  status?: string;
  kind?: string;
}

export interface MotoGpCalendarResponse {
  ok?: boolean;
  season: number;
  seasons?: number[];
  next_race?: MotoGpCalendarEvent | null;
  events?: MotoGpCalendarEvent[];
}

export interface MotoGpStandingRow {
  position: number;
  number?: string;
  rider?: string;
  team?: string;
  bike?: string;
  country?: string;
  points: number;
  wins?: number;
  podiums?: number;
}

export interface MotoGpStandingsResponse {
  ok?: boolean;
  season: number;
  seasons?: number[];
  category?: string;
  categories?: string[];
  standings?: MotoGpStandingRow[];
}

export interface MotoGpSessionItem {
  id: string;
  category?: string;
  name?: string;
  shortname?: string;
  date?: string;
  status?: string;
}

export interface MotoGpClassificationRow {
  position: number;
  number?: string;
  rider?: string;
  team?: string;
  time?: string;
  gap?: string;
  points?: number;
}

export interface MotoGpResultsResponse {
  ok?: boolean;
  season: number;
  seasons?: number[];
  events?: MotoGpCalendarEvent[];
  selected_event?: string;
  sessions?: MotoGpSessionItem[];
  selected_session?: string;
  classification?: MotoGpClassificationRow[];
}

export interface MotoGpReplaySessionRef {
  key: string;
  label: string;
  active?: boolean;
}

export interface MotoGpReplayPlayerItem {
  index: number;
  label: string;
  active?: boolean;
}

export interface MotoGpReplayRoundItem {
  year: number;
  round: number;
  name: string;
  location?: string;
  date?: string;
  date_iso?: string;
  thumbnail?: string;
  session: string;
  session_labels?: string[];
  sessions?: MotoGpReplaySessionRef[];
}

export interface MotoGpReplaysResponse {
  ok?: boolean;
  year: number;
  years?: number[];
  rounds?: MotoGpReplayRoundItem[];
}

export interface MotoGpReplayDetail {
  ok?: boolean;
  year: number;
  round: number;
  session: string;
  session_label?: string;
  player: number;
  name: string;
  location?: string;
  date?: string;
  title?: string;
  thumbnail?: string;
  stream?: string;
  proxy_url?: string;
  type?: string;
  origin?: string;
  duration_seconds?: number | null;
  players?: MotoGpReplayPlayerItem[];
  sessions?: MotoGpReplaySessionRef[];
}

export interface MotoGpAutoResponse {
  ok?: boolean;
  mode: string;
  is_race_day?: boolean;
  server_now?: number;
  simulcast?: SimulcastClock | null;
  replay?: MotoGpReplayDetail | null;
  live_tv?: MotoGpStatusInfo | null;
  motogp?: MotoGpStatusInfo | null;
  checked_at?: string;
}
