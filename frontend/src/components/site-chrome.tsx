"use client";
import { usePathname } from "next/navigation";
import { SiteHeader, SiteFooter, Toast, MobileNavigation } from "./layout";
export function SiteChrome({ children }: { children: React.ReactNode }) {
  const staff = usePathname().startsWith("/staff");
  return (
    <>
      {!staff && <SiteHeader />}
      <main id="main-content">{children}</main>
      {!staff && (
        <>
          <SiteFooter />
          <Toast />
          <MobileNavigation />
        </>
      )}
    </>
  );
}
