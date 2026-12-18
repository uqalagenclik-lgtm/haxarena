class PresenceStore {
  private userToSocket: Map<string, string> = new Map();
  private inMatchUsers: Set<string> = new Set();

  public setOnline(userId: string, socketId: string): void {
    this.userToSocket.set(userId, socketId);
  }

  public setOffline(userId: string, socketId: string): void {
    if (this.userToSocket.get(userId) === socketId) {
      this.userToSocket.delete(userId);
      this.inMatchUsers.delete(userId);
    }
  }

  public getSocketId(userId: string): string | undefined {
    return this.userToSocket.get(userId);
  }

  public setInMatch(userId: string, inMatch: boolean): void {
    if (inMatch) {
      this.inMatchUsers.add(userId);
    } else {
      this.inMatchUsers.delete(userId);
    }
  }

  public getStatus(userId: string): 'ONLINE' | 'IN_MATCH' | 'OFFLINE' {
    if (!this.userToSocket.has(userId)) return 'OFFLINE';
    return this.inMatchUsers.has(userId) ? 'IN_MATCH' : 'ONLINE';
  }
}

export const presence = new PresenceStore();
