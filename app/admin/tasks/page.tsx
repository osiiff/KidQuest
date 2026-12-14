import TasksManagement from "@/components/shared/tasks-management";
import { getAllSubjects, getSubjectsSummary } from "@/lib/actions/subject.action";


const AdminTasksPage = async (props: {
  searchParams: Promise<{
    query: string;
    subject: string;
    task: string;
    question: string;
  }>;
}) => {
  const searchParams = await props.searchParams;

  const searchText = searchParams.query || "";

  const subjects = await getAllSubjects({
    query: searchText,
  });

  const summary = await getSubjectsSummary();

  return (
    <TasksManagement
    subjects={subjects}
    summary={summary}
    searchText={searchText}
    mode="admin"
    />
  );
};

export default AdminTasksPage;
