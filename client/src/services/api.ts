import type {
  AdminOverviewDTO,
  AdminSecurityLogDTO,
  AdminUserRowDTO,
  AvatarEmblemId,
  ClubChatMessage,
  ClubDetail,
  ClubInviteDTO,
  ClubRole,
  ClubSummary,
  FriendDTO,
  FriendRequestDTO,
  GoalCelebrationId,
  KickEffectId,
  LeaderboardEntry,
  PlayerRewardDTO,
  ProfileBannerId,
  ProfileDetailResponse,
  ProgressionOverviewDTO,
  RankedMode,
  RoomSummary,
  SeasonInfo,
  SystemAnnouncementDTO,
  TournamentSummary,
  UserProfile,
} from '@haxarena/shared';

const TOKEN_KEY = 'haxarena_token';
const API_BASE = ((import.meta.env.VITE_SERVER_URL as string | undefined) || '').replace(
  /\/+$/,
  ''
);

export function getAuthToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null): void {
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `İstek başarısız (${res.status})`);
  }
  return data as T;
}

export const api = {
  // Auth
  register: (body: { username: string; password: string; avatarColor?: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  login: (body: { username: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  me: () => request<{ user: UserProfile }>('/api/auth/me'),

  // Profile
  getMyProfile: () => request<ProfileDetailResponse>('/api/profile/me'),

  getProfileByUsername: (username: string) =>
    request<ProfileDetailResponse>(`/api/profile/${encodeURIComponent(username)}`),

  updateProfileCustomization: (body: {
    avatarColor?: string;
    jerseyNumber?: number;
    kickEffect?: KickEffectId;
    goalCelebration?: GoalCelebrationId;
    profileBanner?: ProfileBannerId;
    avatarEmblem?: AvatarEmblemId;
  }) =>
    request<{ profile: UserProfile }>('/api/profile/me', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  updateShowcase: (body: {
    equipFrameId?: string | null;
    equipNameColorId?: string | null;
    equipTitleId?: string | null;
    showcasedIds?: string[];
  }) =>
    request<{ profile: UserProfile; rewards: PlayerRewardDTO[] }>('/api/profile/me/showcase', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  changeUsername: async (username: string) => {
    const res = await request<{ token: string; profile: UserProfile }>('/api/profile/me/username', {
      method: 'PATCH',
      body: JSON.stringify({ username }),
    });
    if (res.token) {
      setAuthToken(res.token);
    }
    return res;
  },

  // Daily Quests, Achievements & Titles
  getMyProgression: () => request<{ progression: ProgressionOverviewDTO }>('/api/quests/me'),

  claimDailyQuest: (questKey: string) =>
    request<{
      xpAwarded: number;
      bonusAwarded: number;
      progression: ProgressionOverviewDTO;
      profile: UserProfile;
    }>(`/api/quests/daily/${encodeURIComponent(questKey)}/claim`, {
      method: 'POST',
    }),

  equipTitle: (rewardId: string | null) =>
    request<{ progression: ProgressionOverviewDTO; profile: UserProfile }>('/api/quests/title', {
      method: 'PATCH',
      body: JSON.stringify({ rewardId }),
    }),

  // Leaderboard
  getPlayerLeaderboard: (mode: RankedMode = 'RANKED_3V3') =>
    request<{ season: SeasonInfo; mode: RankedMode; leaderboard: LeaderboardEntry[] }>(
      `/api/leaderboard/players?mode=${encodeURIComponent(mode)}`
    ),

  getClubLeaderboard: () =>
    request<{ leaderboard: ClubSummary[] }>('/api/leaderboard/clubs'),

  // Clubs
  listClubs: (search = '') =>
    request<{ clubs: ClubSummary[] }>(`/api/clubs${search ? `?q=${encodeURIComponent(search)}` : ''}`),

  getClubDetail: (clubId: string) =>
    request<{ club: ClubDetail }>(`/api/clubs/${encodeURIComponent(clubId)}`),

  getMyInvites: () => request<{ invites: ClubInviteDTO[] }>('/api/clubs/invites/me'),

  createClub: (body: {
    name: string;
    tag: string;
    description: string;
    primaryColor: string;
    secondaryColor: string;
  }) =>
    request<{ club: ClubDetail; profile: UserProfile }>('/api/clubs', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateClub: (
    clubId: string,
    body: Partial<{
      name: string;
      tag: string;
      description: string;
      primaryColor: string;
      secondaryColor: string;
    }>
  ) =>
    request<{ club: ClubDetail }>(`/api/clubs/${encodeURIComponent(clubId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  applyToClub: (clubId: string, message: string) =>
    request<{ ok: boolean }>(`/api/clubs/${encodeURIComponent(clubId)}/apply`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  handleApplication: (clubId: string, appId: string, action: 'ACCEPT' | 'REJECT') =>
    request<{ ok: boolean }>(
      `/api/clubs/${encodeURIComponent(clubId)}/applications/${encodeURIComponent(appId)}`,
      {
        method: 'POST',
        body: JSON.stringify({ action }),
      }
    ),

  inviteToClub: (clubId: string, username: string) =>
    request<{ ok: boolean }>(`/api/clubs/${encodeURIComponent(clubId)}/invite`, {
      method: 'POST',
      body: JSON.stringify({ username }),
    }),

  respondToInvite: (inviteId: string, action: 'ACCEPT' | 'REJECT') =>
    request<{ ok: boolean; profile?: UserProfile }>(
      `/api/clubs/invites/${encodeURIComponent(inviteId)}`,
      {
        method: 'POST',
        body: JSON.stringify({ action }),
      }
    ),

  updateMemberRole: (clubId: string, memberId: string, role: ClubRole) =>
    request<{ ok: boolean }>(
      `/api/clubs/${encodeURIComponent(clubId)}/members/${encodeURIComponent(memberId)}/role`,
      {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }
    ),

  kickClubMember: (clubId: string, memberId: string) =>
    request<{ ok: boolean }>(
      `/api/clubs/${encodeURIComponent(clubId)}/members/${encodeURIComponent(memberId)}`,
      {
        method: 'DELETE',
      }
    ),

  leaveClub: (clubId: string) =>
    request<{ ok: boolean; profile: UserProfile }>(
      `/api/clubs/${encodeURIComponent(clubId)}/leave`,
      { method: 'POST' }
    ),

  disbandClub: (clubId: string) =>
    request<{ ok: boolean; profile: UserProfile }>(
      `/api/clubs/${encodeURIComponent(clubId)}`,
      { method: 'DELETE' }
    ),

  getClubMessages: (clubId: string) =>
    request<{ messages: ClubChatMessage[] }>(
      `/api/clubs/${encodeURIComponent(clubId)}/messages`
    ),

  // Friends
  getFriends: () =>
    request<{ friends: FriendDTO[]; requests: FriendRequestDTO[] }>('/api/friends'),

  sendFriendRequest: (username: string) =>
    request<{ ok: boolean; acceptedImmediately?: boolean }>('/api/friends/request', {
      method: 'POST',
      body: JSON.stringify({ username }),
    }),

  respondFriendRequest: (id: string, action: 'ACCEPT' | 'REJECT') =>
    request<{ ok: boolean }>(`/api/friends/requests/${encodeURIComponent(id)}`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),

  removeFriend: (friendUserId: string) =>
    request<{ ok: boolean }>(`/api/friends/${encodeURIComponent(friendUserId)}`, {
      method: 'DELETE',
    }),

  // Admin Console (requires isAdmin)
  adminGetOverview: () => request<AdminOverviewDTO>('/api/admin/overview'),

  adminListUsers: (q = '') =>
    request<{ users: AdminUserRowDTO[] }>(
      `/api/admin/users${q ? `?q=${encodeURIComponent(q)}` : ''}`
    ),

  adminModerateUser: (
    userId: string,
    body: {
      action:
        | 'BAN'
        | 'UNBAN'
        | 'MUTE'
        | 'UNMUTE'
        | 'SET_ADMIN'
        | 'GRANT_CHAMPION'
        | 'CLEAR_CHAMPION'
        | 'SET_RANK';
      reason?: string;
      durationMinutes?: number;
      isAdmin?: boolean;
      streak?: number;
      mode?: RankedMode;
      rankIndex?: number;
      rp?: number;
    }
  ) =>
    request<{ ok: boolean; message: string }>(
      `/api/admin/users/${encodeURIComponent(userId)}/moderate`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      }
    ),

  adminDeleteUser: (userId: string) =>
    request<{ ok: boolean; message: string }>(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    }),

  adminListRooms: () => request<{ rooms: RoomSummary[] }>('/api/admin/rooms'),

  adminCloseRoom: (roomId: string) =>
    request<{ ok: boolean }>(`/api/admin/rooms/${encodeURIComponent(roomId)}`, {
      method: 'DELETE',
    }),

  adminListTournaments: () => request<{ tournaments: TournamentSummary[] }>('/api/admin/tournaments'),

  adminForceStartTournament: (tournamentId: string) =>
    request<{ ok: boolean }>(
      `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/start`,
      { method: 'POST' }
    ),

  adminSendAnnouncement: (message: string) =>
    request<{ ok: boolean; announcement: SystemAnnouncementDTO }>('/api/admin/announcement', {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  adminGetSecurityLogs: () => request<{ logs: AdminSecurityLogDTO[] }>('/api/admin/security'),
};
