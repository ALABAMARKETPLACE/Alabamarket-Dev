"use client";
import React, { useState, useEffect } from "react";
import { Layout } from "antd";

import Header from "../_components/header";
import SideBar from "../_components/sideBar";

function ScreenLayout(props: any) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen);
  };

  const closeSidebar = () => {
    setSidebarOpen(false);
  };

  // Close sidebar when window is resized to desktop size
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 768) {
        setSidebarOpen(false);
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <Layout>
      <Header 
        data={{
          ...props?.data,
          type: props?.data?.type || props?.data?.user?.type,
          role: props?.data?.role || props?.data?.user?.role,
        }} 
        onMenuClick={toggleSidebar} 
        sidebarOpen={sidebarOpen} 
      />
      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          className="dashboard-SideBarOverlay"
          onClick={closeSidebar}
        />
      )}
      {/* These MUST stay inline. antd injects `.ant-layout-sider { position: relative }`
          at runtime, after this app's stylesheet; both are single-class selectors, so
          source order decides and antd wins. Move `position: fixed` into style.scss and
          the sider drops back into flow — taking 260px of its own while
          .dashboard-ContentLayout still applies its 260px margin-left, which shows up as
          a large empty gap between the sidebar and the page. Inline styles outrank both. */}
      <Layout.Sider
        width={260}
        className={`dashboard-SideBarContainer ${sidebarOpen ? "open" : ""}`}
        style={{
          backgroundColor: "#fff",
          height: "100vh",
          position: "fixed",
          left: 0,
          top: 0,
          bottom: 0,
          zIndex: 999,
          // The sider itself clips; the nav list inside is the only scroller.
          overflow: "hidden",
        }}
      >
        <SideBar 
          data={{
            ...props?.data,
            type: props?.data?.type || props?.data?.user?.type,
            role: props?.data?.role || props?.data?.user?.role,
          }} 
          onRouteClick={closeSidebar} 
        />
      </Layout.Sider>
      <Layout className="dashboard-ContentLayout">
        <Layout.Content>
          <div className="dashboard-Layout">{props?.children}</div>
        </Layout.Content>
      </Layout>
    </Layout>
  );
}

export default ScreenLayout;
