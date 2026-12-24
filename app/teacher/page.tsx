import { ArrowBigRight } from "lucide-react";
import Link from "next/link";
import Image from "next/image";

export default function TeacherPage() {
  return (
    <div className="hero">
        <div className="hero-content">
      <h1 className="hero-title text-4xl">
        Teacher Panel
      </h1>
        <p className="hero-text">
            Create and manage your subjects, tasks, and questions in one place. Keep your learning materials organized and make learning fun for your students!
        </p>

      <Link href="/teacher/subjects" className="hero-actions">
        <button className="btn-primary m-3">
            My Subjects <ArrowBigRight/>
        </button>
      </Link>
      </div>
        <Image className="hero-cat-image" src='/questions-cat.png' alt="Cat" width={300} height={200}/>
    </div>
  );
}