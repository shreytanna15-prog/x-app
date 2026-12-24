import * as SecureStore from "expo-secure-store";

type ClerkTokenCache = {
  getToken: (key: string) => Promise<string | null | undefined>;
  saveToken: (key: string, token: string) => Promise<void>;
  clearToken?: (key: string) => void | Promise<void>;
};

const secureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

function createTokenCache(): ClerkTokenCache {
  return {
    async getToken(key) {
      try {
        return await SecureStore.getItemAsync(key, secureStoreOptions);
      } catch {
        await SecureStore.deleteItemAsync(key, secureStoreOptions);
        return null;
      }
    },
    saveToken(key, token) {
      return SecureStore.setItemAsync(key, token, secureStoreOptions);
    },
    clearToken(key) {
      return SecureStore.deleteItemAsync(key, secureStoreOptions);
    },
  };
}

export const clerkTokenCache = createTokenCache();
