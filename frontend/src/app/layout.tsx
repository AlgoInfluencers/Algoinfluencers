import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AlgoInfluencers · Influence Research Lab",
  description: "Compare stance labels and simulate how narratives spread through social networks.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
