
import Header from "@/components/shared/header";


export default async function SharedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="app-shell" >
      <Header/>
        <main className="wrapper min-h-96" >{children}</main>
    </div>
   
  );
}