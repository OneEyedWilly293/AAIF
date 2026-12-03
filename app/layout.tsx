import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Support Email Routing",
  description: "Summarise customer support emails and route each to the right team.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden>
              ⇢
            </span>
            Support Email Routing
          </Link>
          <nav>
            <Link href="/">New case</Link>
            <Link href="/cases">CRM cases</Link>
          </nav>
        </header>
        <main className="container">{children}</main>
        <footer className="footer">
          HappyHuggers · AI proposes, the coordinator decides · Routing rules are enforced in code, not by the email
        </footer>
      </body>
    </html>
  );
}
