import type {
  AvatarEmblemId,
  GoalCelebrationId,
  KickEffectId,
  ProfileBannerId,
  PublicSkillTier,
  QuickChatId,
  StadiumSize,
  StadiumThemeId,
} from './constants';
import type { RankTierId } from './elo';

export type Team = 'RED' | 'BLUE';
export type SlotTeam = Team | 'SPECTATOR';
export type RankedMode = 'RANKED_3V3' | 'RANKED_5V5';
export type LegacyRankedMode = 'RANKED_1V1' | 'RANKED_2V2';
export type GameMode =
  | 'PRACTICE'
  | 'CUSTOM'
  | RankedMode
  | LegacyRankedMode
  | 'CVC'
  | 'TOURNAMENT';
export type ClubRole = 'LEADER' | 'CAPTAIN' | 'MEMBER';
export type MatchPhase =
  | 'WAITING'
  | 'KICKOFF'
  | 'PLAYING'
  | 'GOAL_SCORED'
  | 'OVERTIME'
  | 'FINISHED';

export interface ClubBadge {
  id: string;
  name: string;
  tag: string;
  primaryColor: string;
  secondaryColor: string;
}

export type RewardCategory =
  | 'CUP'
  | 'MEDAL'
  | 'FRAME'
  | 'NAME_COLOR'
  | 'TITLE'
  | 'GOAL_BANNER';

export interface SeasonInfo {
  id: string;
  number: number;
  name: string;
  startsAt: string;
  endsAt: string;
  daysRemaining: number;
  isActive: boolean;
}

export interface ModeRatingDTO {
  mode: RankedMode;
  rankIndex: number;
  rankLabel: string;
  leagueId: RankTierId;
  rp: number;
  peakRankIndex: number;
  peakRankLabel: string;
  demotionShield: number;
  wins: number;
  losses: number;
  goals: number;
  assists: number;
  saves: number;
  placementPlayed: number;
  /** Only populated for Champion league players (or internal server use) */
  championMmr?: number;
}

export interface SeasonHistoryDTO {
  id: string;
  seasonNumber: number;
  seasonName: string;
  mode: RankedMode;
  finalRankIndex: number;
  finalRankLabel: string;
  peakRankIndex: number;
  peakRankLabel: string;
  wins: number;
  losses: number;
}

export interface PlayerRewardDTO {
  id: string;
  rewardKey: string;
  category: RewardCategory;
  label: string;
  seasonNumber: number | null;
  accentColor: string;
  showcased: boolean;
  equipped: boolean;
  unlockedAt: string;
}

export interface UserProfile {
  id: string;
  username: string;
  avatarColor: string;
  jerseyNumber: number;
  kickEffect: KickEffectId;
  goalCelebration: GoalCelebrationId;
  profileBanner?: ProfileBannerId;
  avatarEmblem?: AvatarEmblemId;
  mmr: number;
  seasonMmrPeak: number;
  placementMatches: number;
  trophies: number;
  championUntil: string | null;
  championStreak: number;
  rankTier: RankTierId;
  equippedFrame: string | null;
  equippedFrameKey?: string | null;
  equippedNameColor: string | null;
  equippedNameKey?: string | null;
  equippedTitle: string | null;
  xp?: number;
  level?: number;
  modeRatings?: ModeRatingDTO[];
  wins: number;
  losses: number;
  goals: number;
  assists: number;
  saves: number;
  club: ClubBadge | null;
  clubRole: ClubRole | null;
  createdAt: string;
  isGuest?: boolean;
  isAdmin?: boolean;
  isBanned?: boolean;
  mutedUntil?: string | null;
  lastUsernameChangeAt?: string | null;
  nextUsernameChangeAt?: string | null;
}

export interface SystemAnnouncementDTO {
  id: string;
  message: string;
  senderName: string;
  createdAt: string;
}

export interface AdminOverviewDTO {
  totalUsers: number;
  registeredToday: number;
  onlineCount: number;
  activeRoomsCount: number;
  totalClubs: number;
  totalMatches: number;
  suspiciousCount: number;
  activeSeason: SeasonInfo;
  uptimeSec: number;
  memoryMb: number;
}

export interface AdminUserRowDTO {
  id: string;
  username: string;
  avatarColor: string;
  jerseyNumber: number;
  clubTag: string | null;
  clubName: string | null;
  isAdmin: boolean;
  isBanned: boolean;
  banReason: string | null;
  mutedUntil: string | null;
  isOnline: boolean;
  wins: number;
  losses: number;
  goals: number;
  trophies: number;
  championStreak: number;
  championUntil: string | null;
  rank3v3Label: string;
  rank3v3Index: number;
  rp3v3: number;
  mmr3v3: number;
  rank5v5Label: string;
  rank5v5Index: number;
  rp5v5: number;
  mmr5v5: number;
  createdAt: string;
}

export interface AdminSecurityLogDTO {
  id: string;
  matchId: string | null;
  mode: string;
  reason: string;
  details: string;
  createdAt: string;
}

export interface MatchHistoryItem {
  id: string;
  mode: GameMode;
  stadiumSize: StadiumSize;
  redScore: number;
  blueScore: number;
  winnerTeam: Team;
  playerTeam: Team;
  won: boolean;
  goals: number;
  assists: number;
  saves: number;
  mmrBefore: number;
  mmrAfter: number;
  mmrDelta: number;
  rpBefore?: number;
  rpAfter?: number;
  rpDelta?: number;
  rankIndexBefore?: number;
  rankIndexAfter?: number;
  durationSec: number;
  isOvertime: boolean;
  createdAt: string;
}

export interface ProfileDetailResponse {
  profile: UserProfile;
  activeSeason: SeasonInfo;
  modeRatings: ModeRatingDTO[];
  seasonHistory: SeasonHistoryDTO[];
  rewards: PlayerRewardDTO[];
  recentMatches: MatchHistoryItem[];
  progression?: ProgressionOverviewDTO;
}

export interface DailyQuestItemDTO {
  key: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  completed: boolean;
  claimed: boolean;
  xpReward: number;
  accentColor: string;
}

export interface AchievementItemDTO {
  key: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  unlocked: boolean;
  xpReward: number;
  rewardTitle: string;
  accentColor: string;
  icon: 'trophy' | 'flame' | 'target' | 'shield' | 'zap' | 'crown' | 'swords' | 'sparkles';
}

export interface ProgressionOverviewDTO {
  dateKey: string;
  msUntilReset: number;
  xp: number;
  level: number;
  currentXpInLevel: number;
  xpForNextLevel: number;
  progressPct: number;
  dailyQuests: DailyQuestItemDTO[];
  dailyAllClaimed: boolean;
  dailyBonusXp: number;
  claimableCount: number;
  achievements: AchievementItemDTO[];
  unlockedAchievementsCount: number;
  titles: PlayerRewardDTO[];
  equippedTitleId: string | null;
}

export interface ProgressionUnlockNotice {
  id: string;
  kind: 'DAILY_QUEST' | 'ACHIEVEMENT';
  title: string;
  subtitle: string;
  rewardTitle?: string;
  xpReward?: number;
  accentColor: string;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  username: string;
  avatarColor: string;
  jerseyNumber: number;
  mmr: number;
  rankIndex: number;
  rankLabel: string;
  rp: number;
  trophies: number;
  championUntil: string | null;
  championStreak: number;
  rankTier: RankTierId;
  equippedFrame: string | null;
  equippedNameColor: string | null;
  equippedTitle: string | null;
  wins: number;
  losses: number;
  goals: number;
  clubTag: string | null;
}

export interface ClubRewardDTO {
  id: string;
  rewardKey: string;
  category: 'CUP' | 'MEDAL' | 'PERK';
  label: string;
  description: string;
  accentColor: string;
  unlockedAt: string;
}

export interface ClubSummary {
  id: string;
  name: string;
  tag: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  points: number;
  trophies: number;
  wins: number;
  losses: number;
  memberCount: number;
  createdAt: string;
}

export interface ClubMemberDTO {
  id: string;
  username: string;
  avatarColor: string;
  jerseyNumber: number;
  mmr: number;
  rankIndex?: number;
  rankTier: RankTierId;
  role: ClubRole;
  wins: number;
  losses: number;
  isOnline?: boolean;
}

export interface ClubApplicationDTO {
  id: string;
  clubId: string;
  userId: string;
  username: string;
  avatarColor: string;
  mmr: number;
  message: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  createdAt: string;
}

export interface ClubInviteDTO {
  id: string;
  clubId: string;
  clubName: string;
  clubTag: string;
  inviterUsername: string;
  inviteeId: string;
  inviteeUsername: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  createdAt: string;
}

export interface ClubDetail extends ClubSummary {
  members: ClubMemberDTO[];
  applications: ClubApplicationDTO[];
  pendingInvites: ClubInviteDTO[];
  rewards: ClubRewardDTO[];
}

export interface ClubChatMessage {
  id: string;
  clubId: string;
  userId: string;
  username: string;
  role: ClubRole;
  avatarColor: string;
  content: string;
  createdAt: string;
}

export interface GlobalChatMessage {
  id: string;
  userId: string | null;
  username: string;
  isGuest: boolean;
  jerseyNumber: number;
  avatarColor: string;
  avatarEmblem: AvatarEmblemId;
  clubTag: string | null;
  clubPrimaryColor: string | null;
  equippedFrame: string | null;
  equippedFrameKey: string | null;
  equippedNameColor: string | null;
  equippedNameKey: string | null;
  equippedTitle: string | null;
  championStreak: number;
  content: string;
  createdAt: string;
}

export interface WhisperMessage {
  id: string;
  fromUserId: string;
  fromUsername: string;
  fromAvatarColor: string;
  fromJerseyNumber: number;
  fromAvatarEmblem: AvatarEmblemId;
  fromClubTag: string | null;
  fromClubPrimaryColor: string | null;
  fromEquippedFrame: string | null;
  fromEquippedFrameKey: string | null;
  fromEquippedNameColor: string | null;
  fromEquippedNameKey: string | null;
  toUserId: string;
  toUsername: string;
  content: string;
  createdAt: string;
}

export interface RoomConfig {
  name: string;
  hasPassword: boolean;
  maxPlayersPerTeam: 1 | 2 | 3 | 5;
  stadiumSize: StadiumSize;
  stadiumTheme: StadiumThemeId;
  scoreLimit: number;
  timeLimitSec: number;
  mode: GameMode;
  isOfficial?: boolean;
  skillTier?: PublicSkillTier;
  autoPlay?: boolean;
  fillWithBots?: boolean;
  practiceType?: 'FREE' | 'BOT_1V1' | 'BOT_2V2' | 'BOT_3V3' | 'BOT_5V5';
  tournamentId?: string;
  tournamentMatchId?: string;
  tournamentRoundLabel?: string;
  redClub?: ClubBadge | null;
  blueClub?: ClubBadge | null;
}

export interface RoomSummary {
  id: string;
  code: string;
  name: string;
  mode: GameMode;
  isOfficial?: boolean;
  skillTier?: PublicSkillTier;
  autoPlay?: boolean;
  fillWithBots?: boolean;
  hasPassword: boolean;
  stadiumSize: StadiumSize;
  stadiumTheme: StadiumThemeId;
  maxPlayersPerTeam: 1 | 2 | 3 | 5;
  playerCount: number;
  redHumanCount: number;
  blueHumanCount: number;
  redBotCount: number;
  blueBotCount: number;
  spectatorCount: number;
  maxTotalPlayers: number;
  phase: MatchPhase;
  redScore: number;
  blueScore: number;
  winStreak?: number;
  winStreakTeam?: Team | null;
  hostName: string;
  redClubTag?: string | null;
  blueClubTag?: string | null;
}

export interface RoomPlayerSlot {
  id: string;
  userId: string | null;
  username: string;
  clubTag: string | null;
  avatarColor: string;
  jerseyNumber: number;
  kickEffect: KickEffectId;
  goalCelebration: GoalCelebrationId;
  championStreak: number;
  mmr: number;
  rankIndex?: number;
  isGuest: boolean;
  isBot: boolean;
  isHost: boolean;
  isAdmin?: boolean;
  pingMs?: number;
  team: SlotTeam;
  connected: boolean;
}

export interface PickCandidateDTO {
  id: string;
  username: string;
  clubTag: string | null;
  avatarColor: string;
  jerseyNumber: number;
  mmr: number;
  rankIndex?: number;
  goals: number;
  assists: number;
  saves: number;
  interceptions: number;
  totalPoints: number;
}

export interface PickPhaseState {
  captainId: string;
  captainName: string;
  pickingTeam: Team;
  picksRemaining: number;
  deadlineTimestamp: number;
  candidates: PickCandidateDTO[];
}

export interface RoomState {
  id: string;
  code: string;
  config: RoomConfig;
  phase: MatchPhase;
  redScore: number;
  blueScore: number;
  timeRemainingSec: number;
  isOvertime: boolean;
  players: RoomPlayerSlot[];
  hostId: string | null;
  spectatorCount: number;
  teamLocked?: boolean;
  paused?: boolean;
  pausedBy?: string | null;
  bannedCount?: number;
  /** True when the room runs true WebRTC P2P Host physics in the Host's browser Web Worker */
  isP2PHosted?: boolean;
  /** Monotonic counter bumped on match start / restart / stop so P2P Host & Peers stay locked in sync */
  matchSerial?: number;
  winStreak?: number;
  winStreakTeam?: Team | null;
  pickPhase?: PickPhaseState | null;
}

export interface InputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  kick: boolean;
  powerKick?: boolean;
  /** -1 = Left Falso (Z + Kick), 0 = Straight, +1 = Right Falso (C + Kick) */
  curve?: -1 | 0 | 1;
  sprint?: boolean;
}

export interface PlayerEntitySnapshot {
  id: string;
  username: string;
  clubTag: string | null;
  avatarColor: string;
  jerseyNumber: number;
  kickEffect: KickEffectId;
  championStreak: number;
  team: Team;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kickActive: boolean;
  kickFlash: boolean;
  stamina: number;
  sprinting: boolean;
  isBot: boolean;
}

export type BallShotType = 'normal' | 'power' | 'curve';

export interface BallEntitySnapshot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin?: number;
  shotType?: BallShotType;
}

export interface VisualImpactEvent {
  id: number;
  type: 'kick' | 'post' | 'goal';
  x: number;
  y: number;
  effect?: KickEffectId;
  celebration?: GoalCelebrationId;
  shotType?: BallShotType;
  team?: Team;
  intensity?: number;
}

export interface GoalEventInfo {
  scoringTeam: Team;
  scorerName: string;
  assistName: string | null;
  isOwnGoal: boolean;
  isGoldenGoal: boolean;
  celebration: GoalCelebrationId;
}

export interface MatchPlayerStatRow {
  id: string;
  userId: string | null;
  username: string;
  clubTag: string | null;
  jerseyNumber: number;
  avatarColor: string;
  team: Team;
  isBot: boolean;
  goals: number;
  assists: number;
  saves: number;
  interceptions: number;
  totalPoints: number;
  isMvp: boolean;
  mmrAfter?: number;
  mmrDelta?: number;
  rankIndexAfter?: number;
  rankLabelAfter?: string;
  rpAfter?: number;
  rpDelta?: number;
  promoted?: boolean;
  demoted?: boolean;
  shieldSaved?: boolean;
}

export interface MatchEndSummary {
  winnerTeam: Team;
  redScore: number;
  blueScore: number;
  isOvertime: boolean;
  mode: GameMode;
  tournamentId?: string;
  tournamentMatchId?: string;
  tournamentRoundLabel?: string;
  trophyAwarded?: boolean;
  championStreakAfter?: number;
  forfeited?: boolean;
  scoreboard: MatchPlayerStatRow[];
  mmrChanges: Array<{
    userId: string;
    username: string;
    team: Team;
    mmrBefore: number;
    mmrAfter: number;
    delta: number;
    rankIndexBefore?: number;
    rankIndexAfter?: number;
    rpBefore?: number;
    rpAfter?: number;
    rpDelta?: number;
    promoted?: boolean;
    demoted?: boolean;
    shieldSaved?: boolean;
    goals: number;
    assists: number;
    saves: number;
  }>;
  clubPointsAwarded?: {
    redClubTag?: string;
    blueClubTag?: string;
    redPoints: number;
    bluePoints: number;
  };
}

export interface GameSnapshot {
  tick: number;
  timestamp: number;
  phase: MatchPhase;
  kickoffTeam: Team | null;
  kickoffTouched: boolean;
  redScore: number;
  blueScore: number;
  timeRemainingSec: number;
  isOvertime: boolean;
  ball: BallEntitySnapshot;
  players: PlayerEntitySnapshot[];
  lastGoal: GoalEventInfo | null;
  impacts?: VisualImpactEvent[];
}

export type SoundEffectType =
  | 'kick'
  | 'post'
  | 'goal'
  | 'golden_goal'
  | 'hat_trick'
  | 'save'
  | 'countdown'
  | 'countdown_final'
  | 'overtime'
  | 'whistle'
  | 'fulltime'
  | 'quest_complete';

export interface RoomChatMessage {
  id: string;
  roomId: string;
  senderId: string | null;
  senderName: string;
  clubTag: string | null;
  team: SlotTeam | 'SYSTEM';
  isTeamOnly?: boolean;
  content: string;
  timestamp: number;
}

export interface TeamQuickChatEvent {
  id: QuickChatId;
  playerId: string;
  username: string;
  team: Team;
  text: string;
  timestamp: number;
}

export interface QueueStatus {
  inQueue: boolean;
  mode: RankedMode | null;
  elapsedSec: number;
  playersInQueue: number;
}

export interface CreateRoomPayload {
  name: string;
  password?: string;
  maxPlayersPerTeam: 1 | 2 | 3 | 5;
  stadiumSize: StadiumSize;
  stadiumTheme?: StadiumThemeId;
  scoreLimit: number;
  timeLimitSec: number;
  mode?: 'CUSTOM' | 'CVC';
  skillTier?: PublicSkillTier;
  autoPlay?: boolean;
  fillWithBots?: boolean;
}

export interface StartPracticePayload {
  practiceType: 'FREE' | 'BOT_1V1' | 'BOT_2V2' | 'BOT_3V3' | 'BOT_5V5';
  stadiumSize: StadiumSize;
  stadiumTheme?: StadiumThemeId;
}

export interface FriendDTO {
  friendshipId: string;
  userId: string;
  username: string;
  clubTag: string | null;
  avatarColor: string;
  jerseyNumber: number;
  mmr: number;
  championStreak: number;
  status: 'ONLINE' | 'IN_MATCH' | 'OFFLINE';
}

export interface FriendRequestDTO {
  id: string;
  userId: string;
  username: string;
  avatarColor: string;
  mmr: number;
  direction: 'INCOMING' | 'OUTGOING';
  createdAt: string;
}

export interface PartyMemberDTO {
  userId: string;
  username: string;
  clubTag: string | null;
  avatarColor: string;
  jerseyNumber: number;
  mmr: number;
  championStreak: number;
  isLeader: boolean;
}

export interface PartyState {
  id: string;
  code: string;
  leaderUserId: string;
  maxSize: number;
  members: PartyMemberDTO[];
}

export interface PartyInviteDTO {
  partyId: string;
  partyCode: string;
  inviterUserId: string;
  inviterUsername: string;
  memberCount: number;
}

export type TournamentStatus = 'UPCOMING' | 'REGISTERING' | 'IN_PROGRESS' | 'FINISHED';
export type TournamentMatchStatus = 'PENDING' | 'LIVE' | 'FINISHED';
export type TournamentFormat = '1V1' | '3V3' | 'CLUB_5V5';

export interface ActiveChampionDTO {
  userId: string;
  username: string;
  clubTag: string | null;
  avatarColor: string;
  jerseyNumber: number;
  trophies: number;
  championStreak: number;
  championUntil: string;
}

export interface TournamentParticipant {
  userId: string;
  username: string;
  clubTag: string | null;
  clubId?: string | null;
  avatarColor: string;
  jerseyNumber: number;
  mmr: number;
  championStreak: number;
}

export interface TournamentEntry {
  id: string;
  name: string;
  tag: string | null;
  primaryColor: string;
  secondaryColor?: string;
  clubId?: string | null;
  members: TournamentParticipant[];
}

export interface TournamentMatchSlot {
  id: string;
  roundIndex: number;
  matchIndex: number;
  roundLabel: string;
  playerA: TournamentParticipant | null;
  playerB: TournamentParticipant | null;
  entryA?: TournamentEntry | null;
  entryB?: TournamentEntry | null;
  scoreA: number;
  scoreB: number;
  winnerUserId: string | null;
  winnerEntryId?: string | null;
  isBye?: boolean;
  status: TournamentMatchStatus;
  roomId: string | null;
}

export interface TournamentSummary {
  id: string;
  name: string;
  hostUserId?: string;
  hostUsername: string;
  format: TournamentFormat;
  isOfficial: boolean;
  scheduledStartAt: number | null;
  maxPlayers: 4 | 8;
  maxEntries: number;
  playerCount: number;
  entryCount: number;
  stadiumTheme: StadiumThemeId;
  scoreLimit: number;
  timeLimitSec: number;
  status: TournamentStatus;
  championUsername: string | null;
  championClubTag?: string | null;
  championStreak: number;
  createdAt: number;
}

export interface TournamentDetail extends TournamentSummary {
  participants: TournamentParticipant[];
  entries: TournamentEntry[];
  matches: TournamentMatchSlot[];
}

export interface CreateTournamentPayload {
  name: string;
  format?: TournamentFormat;
  maxPlayers: 4 | 8;
  stadiumTheme: StadiumThemeId;
  scoreLimit: number;
  timeLimitSec: number;
}

export interface ClientToServerEvents {
  'ping:check': (sentAt: number, cb: (sentAt: number) => void) => void;
  'ping:report': (pingMs: number) => void;
  'rooms:list': (cb: (rooms: RoomSummary[]) => void) => void;
  'room:create': (
    payload: CreateRoomPayload,
    cb: (res: { ok: boolean; room?: RoomState; error?: string }) => void
  ) => void;
  'room:practice': (
    payload: StartPracticePayload,
    cb: (res: { ok: boolean; room?: RoomState; error?: string }) => void
  ) => void;
  'room:join': (
    payload: { roomIdOrCode: string; password?: string },
    cb: (res: { ok: boolean; room?: RoomState; error?: string }) => void
  ) => void;
  'room:leave': () => void;
  'room:switchTeam': (payload: { team: SlotTeam; targetPlayerId?: string }) => void;
  'room:pickPlayer': (
    payload: { candidateId: string },
    cb?: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'room:startMatch': () => void;
  'room:stopMatch': () => void;
  'room:kickPlayer': (payload: { targetPlayerId: string }) => void;
  'room:banPlayer': (payload: { targetPlayerId: string }) => void;
  'room:clearBans': () => void;
  'room:toggleAdmin': (payload: { targetPlayerId: string }) => void;
  'room:togglePause': () => void;
  'room:restartMatch': () => void;
  'room:addBot': (payload?: { team?: SlotTeam }) => void;
  'room:removeBot': (payload: { botId: string }) => void;
  'room:autoAssign': () => void;
  'room:shuffleTeams': () => void;
  'room:resetTeams': () => void;
  'room:toggleTeamLock': () => void;
  'room:updateConfig': (
    payload: Partial<
      Pick<RoomConfig, 'stadiumSize' | 'stadiumTheme' | 'scoreLimit' | 'timeLimitSec' | 'maxPlayersPerTeam'>
    >
  ) => void;
  'game:input': (input: InputState) => void;
  'game:quickChat': (id: QuickChatId) => void;
  'p2p:signal': (payload: {
    targetPlayerId: string;
    kind: 'ready' | 'offer' | 'answer' | 'ice';
    data: unknown;
  }) => void;
  'p2p:relay': (payload: {
    targetPlayerId: string;
    channel: 'fast' | 'reliable';
    data: unknown;
  }) => void;
  'p2p:matchEvent': (payload: {
    type: 'goal' | 'ended';
    redScore: number;
    blueScore: number;
    timeRemainingSec: number;
    isOvertime: boolean;
    goal?: GoalEventInfo;
    winnerTeam?: Team;
    summary?: MatchEndSummary;
  }) => void;
  'chat:send': (content: string) => void;
  'queue:join': (
    mode: RankedMode,
    cb: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'queue:leave': () => void;
  'party:get': (cb: (party: PartyState | null) => void) => void;
  'party:create': (cb: (res: { ok: boolean; party?: PartyState; error?: string }) => void) => void;
  'party:joinCode': (
    code: string,
    cb: (res: { ok: boolean; party?: PartyState; error?: string }) => void
  ) => void;
  'party:invite': (
    username: string,
    cb: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'party:respondInvite': (
    payload: { partyId: string; accept: boolean },
    cb: (res: { ok: boolean; party?: PartyState; error?: string }) => void
  ) => void;
  'party:leave': (cb?: (res: { ok: boolean }) => void) => void;
  'party:kick': (
    targetUserId: string,
    cb?: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'tournament:list': (cb: (list: TournamentSummary[]) => void) => void;
  'tournament:champions': (cb: (list: ActiveChampionDTO[]) => void) => void;
  'tournament:get': (
    tournamentId: string,
    cb: (res: { ok: boolean; tournament?: TournamentDetail; error?: string }) => void
  ) => void;
  'tournament:create': (
    payload: CreateTournamentPayload,
    cb: (res: { ok: boolean; tournament?: TournamentDetail; error?: string }) => void
  ) => void;
  'tournament:join': (
    tournamentId: string,
    cb: (res: { ok: boolean; tournament?: TournamentDetail; error?: string }) => void
  ) => void;
  'tournament:leave': (
    tournamentId: string,
    cb: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'tournament:spectate': (
    payload: { tournamentId: string; matchId: string },
    cb: (res: { ok: boolean; room?: RoomState; error?: string }) => void
  ) => void;
  'tournament:startNow': (
    tournamentId: string,
    cb: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'tournament:rejoinMatch': (
    payload: { tournamentId: string; matchId: string },
    cb: (res: { ok: boolean; room?: RoomState; error?: string }) => void
  ) => void;
  'club:joinChannel': (clubId: string) => void;
  'club:leaveChannel': (clubId: string) => void;
  'club:sendMessage': (
    payload: { clubId: string; content: string },
    cb?: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'globalChat:history': (
    cb: (res: { messages: GlobalChatMessage[]; onlineCount: number }) => void
  ) => void;
  'globalChat:send': (
    content: string,
    cb?: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'whisper:history': (cb: (messages: WhisperMessage[]) => void) => void;
  'whisper:send': (
    payload: { toUsername: string; content: string },
    cb?: (res: { ok: boolean; error?: string; message?: WhisperMessage }) => void
  ) => void;
}

export interface ServerToClientEvents {
  'rooms:updated': (rooms: RoomSummary[]) => void;
  'room:state': (state: RoomState) => void;
  'room:kicked': (reason: string) => void;
  'game:snapshot': (snapshot: GameSnapshot) => void;
  'game:sound': (sound: SoundEffectType) => void;
  'game:quickChat': (event: TeamQuickChatEvent) => void;
  'game:ended': (summary: MatchEndSummary) => void;
  'p2p:signal': (payload: {
    fromPlayerId: string;
    kind: 'ready' | 'offer' | 'answer' | 'ice';
    data: unknown;
  }) => void;
  'p2p:relay': (payload: {
    fromPlayerId: string;
    channel: 'fast' | 'reliable';
    data: unknown;
  }) => void;
  'chat:message': (msg: RoomChatMessage) => void;
  'queue:status': (status: QueueStatus) => void;
  'queue:matched': (room: RoomState) => void;
  'party:state': (party: PartyState | null) => void;
  'party:inviteReceived': (invite: PartyInviteDTO) => void;
  'tournaments:updated': (list: TournamentSummary[]) => void;
  'tournament:updated': (detail: TournamentDetail) => void;
  'tournament:matchReady': (room: RoomState) => void;
  'club:message': (msg: ClubChatMessage) => void;
  'globalChat:message': (msg: GlobalChatMessage) => void;
  'globalChat:online': (onlineCount: number) => void;
  'whisper:message': (msg: WhisperMessage) => void;
  'system:announcement': (announcement: SystemAnnouncementDTO) => void;
  'account:banned': (reason: string) => void;
  'profile:updated': (profile: UserProfile) => void;
  'progression:notify': (notices: ProgressionUnlockNotice[]) => void;
}
