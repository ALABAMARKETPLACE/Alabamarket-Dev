import type { Action, ThunkAction } from "@reduxjs/toolkit";
import { combineSlices, configureStore } from "@reduxjs/toolkit";
import { CartSlice } from "@/redux/slice/cartSlice";
import { SettingsSlice } from "@/redux/slice/settingsSlice";
import { CategorySlice } from "@/redux/slice/categorySlice";
import { persistStore, persistReducer } from "redux-persist";
import type { PersistConfig } from "redux-persist";
import storage from "@/redux/storage";
import { LocationSlice } from "@/redux/slice/locationSlice";
import { LanguageSlice } from "@/redux/slice/languageSlice";
import { AuthSlice } from "@/redux/slice/authSlice";
import { CheckoutSlice } from "@/redux/slice/checkoutSlice";
import { UserSlice } from "@/redux/slice/userSlice";
import { paystackSlice } from "@/redux/slice/paystackSlice";
import { LayoutSlice } from "@/redux/slice/layoutSlice";

const rootReducer = combineSlices(
  CartSlice,
  CategorySlice,
  SettingsSlice,
  LocationSlice,
  LanguageSlice,
  AuthSlice,
  CheckoutSlice,
  UserSlice,
  paystackSlice,
  LayoutSlice
);

const PERSIST_WHITELIST = [
  "Cart",
  "Category",
  "Settings",
  "Location",
  "Language",
  "Checkout",
  "User",
  "paystack",
] as const;

/**
 * redux-persist's `whitelist` only decides what gets WRITTEN to storage. On
 * rehydrate the default reconciler merges every key it finds in the stored
 * blob, so a slice removed from the whitelist keeps being restored from blobs
 * written before the change — for "Auth" that meant a stale token overwriting
 * the fresh one on every existing client. This drops anything not whitelisted
 * before merging, so the whitelist governs reads as well.
 *
 * Merge behaviour otherwise matches redux-persist's autoMergeLevel1: shallow,
 * and a slice the reducer already changed while handling REHYDRATE wins over
 * the stored value.
 */
const reconcileWhitelistedOnly = (
  inboundState: unknown,
  originalState: RootState,
  reducedState: RootState,
): RootState => {
  const newState = { ...reducedState } as Record<string, unknown>;
  if (!inboundState || typeof inboundState !== "object") {
    return newState as RootState;
  }

  const inbound = inboundState as Record<string, unknown>;
  const original = originalState as Record<string, unknown>;
  const reduced = reducedState as Record<string, unknown>;

  Object.keys(inbound).forEach((key) => {
    if (key === "_persist") return;
    if (!(PERSIST_WHITELIST as readonly string[]).includes(key)) return;
    if (original[key] !== reduced[key]) return;
    newState[key] = inbound[key];
  });

  return newState as RootState;
};

const persistConfig: PersistConfig<RootState> = {
  key: "alaba-nextjs",
  storage,
  stateReconciler: reconcileWhitelistedOnly,
  // "Auth" is deliberately NOT persisted. The next-auth session cookie is the
  // single source of truth for auth; the Auth slice is only a working copy for
  // apicall.ts, which reads the token from the store rather than from React.
  // Keeping a second copy in localStorage meant a stale token could outlive the
  // session and be restored over a fresh one, and the backend would then reject
  // it — a 401, which apicall.ts turns into a wipe and a redirect to /login.
  // useSyncSessionToken re-seeds the slice from the session on every load.
  whitelist: [...PERSIST_WHITELIST],
};
const persistedReducer = persistReducer(persistConfig, rootReducer);

export type RootState = ReturnType<typeof rootReducer>;

export const makeStore = () => {
  const store = configureStore({
    reducer: persistedReducer,
    middleware: (getDefaultMiddleware) => {
      return getDefaultMiddleware({
        serializableCheck: {
          // Ignore these action types
          ignoredActions: ["persist/PERSIST", "persist/REHYDRATE"],
        },
      }).concat();
    },
  });

  // manualPersist: nothing is read from localStorage until StoreProvider calls
  // persistor.persist() after mount. Without it persistStore() restores state in a
  // microtask at import time — before React hydrates — so the first client render
  // sees persisted data the server never had and hydration fails.
  const persistor = persistStore(store, { manualPersist: true });

  return { store, persistor };
};

let storeInstance: ReturnType<typeof makeStore> | null = null;

const initializeStore = () => {
  if (!storeInstance) {
    storeInstance = makeStore();
  }
  return storeInstance;
};

const { store, persistor } = initializeStore();

export { store, persistor, initializeStore };

export type AppStore = ReturnType<typeof makeStore>["store"];
export type AppDispatch = AppStore["dispatch"];
export type AppThunk<ThunkReturnType = void> = ThunkAction<
  ThunkReturnType,
  RootState,
  unknown,
  Action
>;
