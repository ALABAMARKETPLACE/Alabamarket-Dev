// redux-persist v6 implements `manualPersist` (see persistStore.js: it skips the
// automatic persistor.persist() when the option is set) but never declared it in
// its bundled types, which only list `enhancer`. Declaration-merge it back in so
// store.ts can pass it without an `any` cast. Remove this file if a later version
// ships the option in its own types.
import "redux-persist";

declare module "redux-persist/es/types" {
  interface PersistorOptions {
    manualPersist?: boolean;
  }
}
