"use client";
import { setupListeners } from "@reduxjs/toolkit/query";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { Provider } from "react-redux";
import { store, persistor } from "@/redux/store/store";

interface Props {
  readonly children: ReactNode;
}

export const StoreProvider = ({ children }: Props) => {
  useEffect(() => {
    // Configure listeners using the provided defaults
    // Optional, but required for `refetchOnFocus`/`refetchOnReconnect` behaviors
    const unsubscribe = setupListeners(store.dispatch);

    // Rehydrate only now, after React has hydrated. The store is created with
    // manualPersist, so until this runs the client renders the same empty state
    // the server did — which is what makes hydration match. Persisted values
    // arrive a tick later and re-render normally.
    persistor.persist();

    return () => {
      unsubscribe();
    };
  }, []);

  // No PersistGate: it renders its `loading` prop (null) until rehydration
  // finishes, which would unmount the whole tree for a frame and re-run every
  // effect. The first render is pre-rehydration by design here, so there is
  // nothing left for it to guard.
  return <Provider store={store}>{children}</Provider>;
};
