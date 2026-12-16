import CreateQuestionForm from "@/components/admin/create-question-form";
import { getTeacherQuestionById } from "@/lib/actions/teacher.action";
import { notFound } from "next/navigation";

const UpdateTeacherQuestionPage = async ({
    params,
}: {
    params: Promise<{id: string}>
}) => {

    const {id} = await params;

    const question = await getTeacherQuestionById(id);

    if(!question) notFound();

    return (
        <div className="space-y-5">
            <h1 className="hero-title text-3xl">Update Question</h1>
            <CreateQuestionForm
            type="Update"
            question={question}
            questionId={id}
            mode="teacher"
            />
        </div>
    );
}
 
export default UpdateTeacherQuestionPage;