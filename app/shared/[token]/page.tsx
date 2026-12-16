import TaskQuiz from "@/components/shared/tasks/task-quiz";
import { getSharedTask } from "@/lib/actions/teacher.action";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

const SharedTaskPage = async ({
    params
}: {
    params: Promise<{token: string}>
}) => {

    const {token} = await params;

    const task = await getSharedTask(token);

    if(!task) notFound();

    return (
        <div className="space-y-5 py-5">
            <h1 className="hero-title text-4xl">
                {task.title}
            </h1>

            <p className="hero-text">
                {task.description}
            </p>

            <TaskQuiz
            questions={task.questions}
            mode="shared"
            token={token}
            />

        </div>
    );
}
 
export default SharedTaskPage;