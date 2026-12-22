import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { BackHandler, StyleSheet, View } from "react-native";

export interface BottomSheetPortalEntry {
  id: string;
  node: ReactNode;
  visible: boolean;
  onClose: () => void;
}

export interface BottomSheetPortalActions {
  upsert: (entry: BottomSheetPortalEntry) => void;
  remove: (id: string) => void;
}

interface BottomSheetPortalStore extends BottomSheetPortalActions {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => readonly BottomSheetPortalEntry[];
}

const EMPTY_ENTRIES: readonly BottomSheetPortalEntry[] = [];

const BottomSheetPortalContext = createContext<BottomSheetPortalStore | null>(
  null
);

export function BottomSheetPortalProvider({
  children,
}: {
  children: ReactNode;
}) {
  const entriesRef = useRef<Map<string, BottomSheetPortalEntry>>(new Map());
  const snapshotRef = useRef<readonly BottomSheetPortalEntry[]>(EMPTY_ENTRIES);
  const listenersRef = useRef<Set<() => void>>(new Set());

  const emit = useCallback(() => {
    snapshotRef.current =
      entriesRef.current.size === 0
        ? EMPTY_ENTRIES
        : Array.from(entriesRef.current.values());
    listenersRef.current.forEach((listener) => listener());
  }, []);

  const upsert = useCallback(
    (entry: BottomSheetPortalEntry) => {
      entriesRef.current.set(entry.id, entry);
      emit();
    },
    [emit]
  );

  const remove = useCallback(
    (id: string) => {
      if (entriesRef.current.delete(id)) {
        emit();
      }
    },
    [emit]
  );

  const subscribe = useCallback((listener: () => void) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const getSnapshot = useCallback(() => snapshotRef.current, []);

  const store = useMemo<BottomSheetPortalStore>(
    () => ({ upsert, remove, subscribe, getSnapshot }),
    [upsert, remove, subscribe, getSnapshot]
  );

  return (
    <BottomSheetPortalContext.Provider value={store}>
      {children}
    </BottomSheetPortalContext.Provider>
  );
}

export function useBottomSheetPortal(): BottomSheetPortalActions | null {
  const store = useContext(BottomSheetPortalContext);
  return useMemo(
    () => (store ? { upsert: store.upsert, remove: store.remove } : null),
    [store]
  );
}

export function BottomSheetPortalHost() {
  const store = useContext(BottomSheetPortalContext);
  const noopSubscribe = useCallback(() => () => undefined, []);
  const getEmpty = useCallback(() => EMPTY_ENTRIES, []);

  const entries = useSyncExternalStore(
    store ? store.subscribe : noopSubscribe,
    store ? store.getSnapshot : getEmpty,
    getEmpty
  );

  const entriesRef = useRef(entries);
  entriesRef.current = entries;

  const hasVisibleEntry = entries.some((entry) => entry.visible);

  useEffect(() => {
    if (!hasVisibleEntry) {
      return;
    }
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      const current = entriesRef.current;
      for (let i = current.length - 1; i >= 0; i -= 1) {
        const entry = current[i];
        if (entry.visible) {
          entry.onClose();
          return true;
        }
      }
      return false;
    });
    return () => {
      sub.remove();
    };
  }, [hasVisibleEntry]);

  if (entries.length === 0) {
    return null;
  }

  return (
    <View
      pointerEvents="box-none"
      collapsable={false}
      style={styles.host}
    >
      {entries.map((entry) => (
        <View
          key={entry.id}
          pointerEvents="box-none"
          accessibilityViewIsModal={entry.visible}
          style={StyleSheet.absoluteFill}
        >
          {entry.node}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 900,
  },
});
