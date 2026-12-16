import CreateTaskForm from "@/components/admin/create-task-form";
import { getTeacherTaskById } from "@/lib/actions/teacher.action";
import { notFound } from "next/navigation";

const UpdateTeacherTaskPage = async ({
    params,
}: {
    params: Promise<{id: string}>
}) => {

    const {id} = await params;

    const task = await getTeacherTaskById(id);

    if(!task) notFound();

    return (
        <div className="space-y-5">
            <h1 className="hero-title text-3xl">Update Task</h1>
            <CreateTaskForm
            type="Update"
            task={task}
            taskId={id}
            mode="teacher"
            />
        </div>
    );
}
 
export default UpdateTeacherTaskPage;