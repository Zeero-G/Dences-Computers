import type { Metadata } from "next";
import { StoreProvider } from "@/components/store-provider";
import { SiteChrome } from "@/components/site-chrome";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Dences Computers & Mobile",
    template: "%s | Dences Computers & Mobile",
  },
  description:
    "Explore phones, laptops and accessories at Dences Computers & Mobile. Browse our catalogue and request a quotation.",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body id="top">
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <StoreProvider>
          <SiteChrome>{children}</SiteChrome>
        </StoreProvider>
      </body>
    </html>
  );
}
