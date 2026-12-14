import TasksManagement from "@/components/shared/tasks-management";
import { getTeacherSubjects } from "@/lib/actions/teacher.action";

const TeacherSubjectsPage = async () => {
    const subjects = await getTeacherSubjects();

    const summary = {
        subjectsCount: subjects.length,

        tasksCount: subjects.reduce(
            (total, subject) => 
                total + subject.tasks.length,
            0
        ),

        questionsCount: subjects.reduce(
            (total, subject) => 
                total + subject.tasks.reduce(
                    (count, task) => 
                        count + task.questions.length,
                    0
                ),
                0 
        ),
    };

    return (
        <TasksManagement
        subjects={subjects}
        summary={summary}
        mode="teacher"
        />
    );
}
 
export default TeacherSubjectsPage;