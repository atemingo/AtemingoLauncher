const STORAGE_PREFIX = 'atemingo.playtime.';

export function playtimeIdentity(account) {
  if (!account?.name) return null;
  return `${account.kind || 'player'}:${account.name.trim().toLowerCase()}`;
}

export function readPlaytime(identity) {
  if (!identity) return { seconds: 0, sessions: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}${identity}`) || '{}');
    return {
      seconds: Number.isFinite(saved.seconds) && saved.seconds >= 0 ? saved.seconds : 0,
      sessions: Number.isFinite(saved.sessions) && saved.sessions >= 0 ? saved.sessions : 0,
    };
  } catch (error) {
    console.error('Oyun süresi kaydı okunamadı:', error);
    return { seconds: 0, sessions: 0 };
  }
}

export function savePlaytime(identity, playtime) {
  if (!identity) return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${identity}`, JSON.stringify(playtime));
  } catch (error) {
    console.error('Oyun süresi kaydedilemedi:', error);
  }
}

export function readPlaytimeDetails(identity) {
  if (!identity) return { profiles: [], servers: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(`atemingo.playtime.details.${identity}`) || '{}');
    return {
      profiles: Array.isArray(saved.profiles) ? saved.profiles : [],
      servers: Array.isArray(saved.servers) ? saved.servers : [],
    };
  } catch (error) {
    console.error('Detaylı oyun istatistikleri okunamadı:', error);
    return { profiles: [], servers: [] };
  }
}

export function savePlaytimeSession(identity, session) {
  if (!identity || !session?.profileId || !Number.isFinite(session.seconds) || session.seconds < 0) {
    return readPlaytimeDetails(identity);
  }
  const saved = readPlaytimeDetails(identity);
  const profiles = new Map(saved.profiles.filter((profile) => profile?.id).map((profile) => [profile.id, profile]));
  const profile = profiles.get(session.profileId) || {
    id: session.profileId,
    name: session.profileName,
    seconds: 0,
    sessions: 0,
    versions: [],
  };
  profile.name = session.profileName || profile.name;
  profile.seconds += session.seconds;
  profile.sessions += 1;
  const versions = new Map((profile.versions || []).filter((version) => version?.id).map((version) => [version.id, version]));
  if (session.version) {
    const version = versions.get(session.version) || { id: session.version, seconds: 0, sessions: 0 };
    version.seconds += session.seconds;
    version.sessions += 1;
    versions.set(session.version, version);
  }
  profile.versions = [...versions.values()].sort((a, b) => b.seconds - a.seconds);
  profiles.set(session.profileId, profile);

  const servers = new Map(saved.servers.filter((server) => server?.address).map((server) => [server.address, server]));
  if (session.server) {
    const server = servers.get(session.server) || { address: session.server, sessions: 0 };
    server.sessions += 1;
    servers.set(session.server, server);
  }
  const result = {
    profiles: [...profiles.values()].sort((a, b) => b.seconds - a.seconds).slice(0, 100),
    servers: [...servers.values()].sort((a, b) => b.sessions - a.sessions).slice(0, 100),
  };
  try {
    localStorage.setItem(`atemingo.playtime.details.${identity}`, JSON.stringify(result));
  } catch (error) {
    console.error('Detaylı oyun istatistikleri kaydedilemedi:', error);
  }
  return result;
}
