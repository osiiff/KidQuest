import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { cn } from "@/lib/utils";
import { APP_DESCRIPTION, APP_NAME, SERVER_URL } from "@/lib/constants";
import { ThemeProvider } from "next-themes";


const fredoka = localFont({
  src: "./fonts/Fredoka-Variable.ttf",
  weight: "300 700",
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: {
    template: `%s | Kids Quest`,
    default: APP_NAME,
  },
  description: `${APP_DESCRIPTION}`,
  metadataBase: new URL(SERVER_URL)
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={cn("h-full", "antialiased", fredoka.className)}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider 
        attribute='class'
        defaultTheme="light"
        enableSystem
        disableTransitionOnChange  >
            {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
