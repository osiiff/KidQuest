import CreateTaskForm from "@/components/admin/create-task-form";
import { requireTeacher } from "@/lib/guards/teacher.guards";

const CreateTeacherTaskPage = async () => {
    await requireTeacher();

    return (
        <div className="space-y-5">
            <h1 className="hero-title text-4xl">Create Task</h1>
            <CreateTaskForm type="Create" mode="teacher" />
        </div>
    );
}
 
export default CreateTeacherTaskPage;