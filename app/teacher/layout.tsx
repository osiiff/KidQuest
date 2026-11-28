
import Header from "@/components/shared/header";
import { requireTeacher } from "@/lib/guards/teacher.guards";
import { redirect } from "next/navigation";


export default async function TeacherLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
    try {
        await requireTeacher();
    } catch {
        redirect('/');
    }
  return (
    <div className="app-shell" >
      <Header/>
        <main className="wrapper min-h-96" >{children}</main>
    </div>
   
  );
}
