export const metadata = {
  title: "CITADELLE · Hub",
  description: "Applications de jeu CITADELLE.",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <head>
        <script dangerouslySetInnerHTML={{ __html: "window.CITADELLE_API_MODE = 'polling';" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
