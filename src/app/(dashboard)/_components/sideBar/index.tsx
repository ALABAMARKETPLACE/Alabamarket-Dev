"use client";
import React, {
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  IoChevronDown,
  IoLogOutOutline,
  IoSettingsOutline,
  IoStorefrontOutline,
  IoPeopleOutline,
  IoLayersOutline,
  IoCarOutline,
  IoSpeedometerOutline,
  IoGridOutline,
} from "react-icons/io5";
import type { IconType } from "react-icons";
import DynamicIcon from "./dynamicIcons";
import Routes from "./route.json";
import { signOut } from "next-auth/react";
import { clearReduxData } from "@/lib/clear_redux";
import { useAppDispatch } from "@/redux/hooks";

const COLLAPSE_STORAGE_KEY = "alaba-sidebar-sections";

type NavRoute = {
  id?: string | number;
  menu?: string;
  route?: string;
  icon?: string;
  role?: string[];
  type?: string[];
};

type NavSection = { section?: string; routes?: NavRoute[] };

// Section headers are rows in their own right, so they get an icon like every
// other row. Falls back to a neutral mark for a section added later.
const SECTION_ICONS: Record<string, IconType> = {
  "Platform Home": IoGridOutline,
  "Manage Store": IoStorefrontOutline,
  "Manage People": IoPeopleOutline,
  Extra: IoLayersOutline,
  "Delivery Management": IoCarOutline,
  "Driver Panel": IoSpeedometerOutline,
};

// Collapse state lives in localStorage, which React has to treat as an external
// store: reading it during render would make the first client render disagree
// with the server's and break hydration. useSyncExternalStore handles exactly
// that — getServerSnapshot returns null, so hydration matches, and the real
// value is picked up right after. The `storage` event also keeps other tabs
// in step for free.
const subscribeToStoredSections = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};
const readStoredSections = () =>
  window.localStorage.getItem(COLLAPSE_STORAGE_KEY);
const readStoredSectionsOnServer = () => null;

/**
 * A route is current when the path equals it, or is a child of it. Plain
 * `includes()` would also match unrelated paths that merely contain the route
 * as a substring, which would light up two items at once.
 */
const isRouteActive = (pathname: string | null, route?: string) => {
  if (!pathname || !route) return false;
  return pathname === route || pathname.startsWith(`${route}/`);
};

function SideBar(props: any) {
  const navigation = useRouter();
  const pathname = usePathname();
  const dispatch = useAppDispatch();

  // Choices saved from a previous visit (or another tab).
  const savedRaw = useSyncExternalStore(
    subscribeToStoredSections,
    readStoredSections,
    readStoredSectionsOnServer,
  );
  const saved = useMemo<Record<string, boolean>>(() => {
    try {
      return savedRaw ? JSON.parse(savedRaw) : {};
    } catch {
      // A corrupt value just means we fall back to defaults.
      return {};
    }
  }, [savedRaw]);

  // Toggles made in this tab, which take precedence over what was saved.
  const [sessionOverrides, setSessionOverrides] = useState<
    Record<string, boolean>
  >({});
  const overrides = useMemo(
    () => ({ ...saved, ...sessionOverrides }),
    [saved, sessionOverrides],
  );

  const handleRouteClick = (route?: string) => {
    if (!route) return;
    navigation.push(route);
    // Close sidebar on mobile after navigation
    if (props?.onRouteClick) {
      props.onRouteClick();
    }
  };

  const handleSettingsClick = () => {
    navigation.push("/auth/settings");
    if (props?.onRouteClick) {
      props.onRouteClick();
    }
  };

  const handleLogout = () => {
    signOut();
    clearReduxData(dispatch);
    if (props?.onRouteClick) {
      props.onRouteClick();
    }
  };

  const rawRole = props?.data?.role;
  const userRole = rawRole === "super_admin" ? "admin" : rawRole;
  const userType = props?.data?.type || props?.data?.user?.type;
  const isDeliveryCompany =
    userRole === "delivery_company" || userType === "delivery_company";
  const isDriver = userRole === "driver" || userType === "driver";

  // Filter routes based on user role, then drop sections left with nothing in
  // them, so rendering never has to re-check for emptiness.
  const sections = useMemo(() => {
    let source = Routes as NavSection[];
    if (isDeliveryCompany) {
      // For delivery company, only show "Delivery Management" section
      source = source.filter(
        (item) => item?.section === "Delivery Management",
      );
    } else if (isDriver) {
      // For driver, only show "Driver Panel" section
      source = source.filter((item) => item?.section === "Driver Panel");
    }

    return source
      .map((item) => ({
        name: item?.section as string,
        routes: (item?.routes ?? []).filter((i) => {
          const roleMatch = i?.role?.includes(userRole);
          const typeMatch = i?.type?.includes(userType);
          return roleMatch || typeMatch;
        }),
      }))
      .filter((item) => item.routes.length > 0);
  }, [isDeliveryCompany, isDriver, userRole, userType]);

  // The group holding the current page is the one that should be open by
  // default. A group the user explicitly collapsed stays collapsed and shows a
  // dot instead, rather than springing back open on every navigation.
  const activeSection = useMemo(
    () =>
      sections.find((s) =>
        s.routes.some((r) => isRouteActive(pathname, r?.route)),
      )?.name,
    [sections, pathname],
  );

  const toggleSection = useCallback(
    (name: string, open: boolean) => {
      const next = { ...overrides, [name]: !open };
      setSessionOverrides(next);
      try {
        window.localStorage.setItem(COLLAPSE_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Not being able to remember the choice is not worth failing the click.
      }
    },
    [overrides],
  );

  const renderItem = (route: NavRoute) => (
    <button
      type="button"
      key={route?.id ?? route?.route}
      className={`dashboard-SideBarItem ${
        isRouteActive(pathname, route?.route) ? "active" : ""
      }`}
      aria-current={isRouteActive(pathname, route?.route) ? "page" : undefined}
      onClick={() => handleRouteClick(route?.route)}
    >
      <div>
        <DynamicIcon name={route?.icon} size={20} />
      </div>
      <div className="ashboard-SideBartext1">{route?.menu}</div>
    </button>
  );

  return (
    <main className="dashboard-SideBar">
      <nav className="dashboard-SideBarBox1" aria-label="Dashboard sections">
        {sections.map((item) => {
          // A group holding one link is pure friction — show the link itself.
          if (item.routes.length === 1) {
            return (
              <div className="dashboard-SideBarGroup" key={item.name}>
                {renderItem(item.routes[0])}
              </div>
            );
          }

          const open = overrides[item.name] ?? true;
          const holdsActive = item.name === activeSection;
          const panelId = `sidebar-section-${item.name
            .toLowerCase()
            .replace(/\s+/g, "-")}`;
          const SectionIcon = SECTION_ICONS[item.name] ?? IoLayersOutline;

          return (
            <div
              className={`dashboard-SideBarGroup ${open ? "open" : ""}`}
              key={item.name}
            >
              <button
                type="button"
                className={`dashboard-SideBarGroupToggle ${
                  holdsActive ? "holds-active" : ""
                }`}
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => toggleSection(item.name, open)}
              >
                <span className="dashboard-SideBarGroupIcon">
                  <SectionIcon />
                </span>
                <span className="dashboard-SideBarGroupLabel">{item.name}</span>
                {/* A collapsed group gives no other sign of what it holds, or
                    that the current page is inside it. */}
                {!open ? (
                  holdsActive ? (
                    <span
                      className="dashboard-SideBarGroupDot"
                      aria-label="contains current page"
                    />
                  ) : (
                    <span className="dashboard-SideBarGroupCount">
                      {item.routes.length}
                    </span>
                  )
                ) : null}
                <IoChevronDown className="dashboard-SideBarGroupChevron" />
              </button>

              <div
                id={panelId}
                className="dashboard-SideBarGroupPanel"
                hidden={!open}
              >
                {item.routes.map(renderItem)}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Pinned footer — Settings and Logout stay reachable however long the nav is */}
      <div className="dashboard-SideBarFooter">
        {["admin", "super_admin"].includes(props?.data?.role) ? (
          <button
            type="button"
            className={`dashboard-SideBarItem ${
              "/auth/settings" === pathname ? "active" : ""
            }`}
            onClick={handleSettingsClick}
          >
            <div>
              <IoSettingsOutline />
            </div>
            <div className="ashboard-SideBartext1">Settings</div>
          </button>
        ) : null}
        <button
          type="button"
          className="dashboard-SideBarItem dashboard-SideBarItem--danger"
          onClick={handleLogout}
        >
          <div>
            <IoLogOutOutline />
          </div>
          <div className="ashboard-SideBartext1">Logout</div>
        </button>
      </div>
    </main>
  );
}

export default SideBar;
