import CreateQuestionForm from "@/components/admin/create-question-form";
import { requireTeacher } from "@/lib/guards/teacher.guards";

const CreateTeacherQuestionPage = async () => {
    await requireTeacher();
    return (
        <div className="space-y-5">
            <h1 className="hero-title text-4xl">Create Question</h1>
            <CreateQuestionForm type="Create" mode="teacher" />
        </div>
    );
}
 
export default CreateTeacherQuestionPage;