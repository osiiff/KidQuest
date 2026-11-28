import Link from "next/link";

export default function TeacherPage() {
  return (
    <div>
      <h1 className="hero-title text-4xl">
        Teacher Panel
      </h1>

      <Link href="/teacher/subjects" className="hero-text">
        My Subjects
      </Link>
    </div>
  );
}