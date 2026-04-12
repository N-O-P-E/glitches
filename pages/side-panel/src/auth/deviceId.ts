// deviceId.ts
const KEY = 'auth.deviceId';

export const getOrCreateDeviceId = async (): Promise<string> => {
  const stored = await chrome.storage.local.get(KEY);
  if (stored[KEY]) return stored[KEY] as string;
  const id = crypto.randomUUID();
  await chrome.storage.local.set({ [KEY]: id });
  return id;
};
