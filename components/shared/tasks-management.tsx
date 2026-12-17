import DeleteDialog from "@/components/shared/delete-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  deleteQuestion,
  deleteSubject,
  deleteTask,
} from "@/lib/actions/subject.action";
import {
  Book,
  ChevronDown,
  CircleQuestionMark,
  EllipsisVertical,
  Pencil,
  Plus,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";
import type { Prisma } from "@/lib/generated/prisma/client";
import { deleteTeacherQuestion, deleteTeacherTask } from "@/lib/actions/teacher.action";
import ShareTaskButton from "./share-task-button";

type SubjectWithTasks = Prisma.SubjectGetPayload<{
  include: {
    tasks: {
      include: {
        questions: true;
      };
    };
  };
}>;

type TasksManagementProps = {
  subjects: SubjectWithTasks[];
  summary: {
    subjectsCount: number;
    tasksCount: number;
    questionsCount: number;
  };
  searchText?: string;
  mode?: "admin" | "teacher";
};

const TasksManagement = ({
    subjects,
    summary,
    searchText = '',
    mode = "admin",
}: TasksManagementProps) => {

    const isTeacher = mode === "teacher";

    const basePath = isTeacher
    ? "/teacher/subjects"
    : "/admin/tasks"

    return (
        <div className="space-y-2 py-4">
      <div className="flex-between">
        <div className="flex items-center gap-3 my-4">
          <p className="hero-title text-4xl">
            {isTeacher ? "Teacher Panel" : "Tasks"}
          </p>
          {searchText && (
            <div>
              Filtered by <i>&quot;{searchText}&quot;</i>{' '}
              <Link href={basePath}>
              <button className="btn-secondary">
                Remove Filter
              </button>
              </Link>
            </div>
          )}
        </div>
        {!isTeacher && (
            <button className="btn-primary">
                <Link href="/admin/tasks/create-subject" className="flex"><Plus/> Create New Subject</Link>
            </button>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 pt-4">
        <Card className="border-2 border-rounded p-5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Subjects</CardTitle>
            <Book />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.subjectsCount}</div>
          </CardContent>
        </Card>
        <Card className="border-2 border-rounded p-5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tasks</CardTitle>
            <Pencil />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.tasksCount}</div>
          </CardContent>
        </Card>
        <Card className="border-2 border-rounded p-5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Questions</CardTitle>
            <CircleQuestionMark />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.questionsCount}</div>
          </CardContent>
        </Card>
      </div>
      <div>
        {subjects.map((subject) => (
          <Collapsible
            key={subject.id}
            className="border-rounded border-2 py-2 my-4 bg-purple-50"
          >
            <div className="flex justify-between w-full">
            <CollapsibleTrigger >
              <div className="flex flex-row items-center space-x-2 px-5">
                <ChevronDown />
                <Image
                  src={subject.image}
                  alt={subject.name}
                  width={50}
                  height={50}
                />
                <div className="flex flex-col">
                  <h2 className="hero-title text-2xl m-0 flex justify-start">
                    {subject.name}
                  </h2>
                  <p className="hero-text text-sm m-0">{subject.description}</p>
                </div>
              </div>
            </CollapsibleTrigger>
                <div className="px-5">
                    {!isTeacher && (
                        <>
                        <Link href={`/admin/tasks/${subject.id}`}>
                        <p className="btn-secondary p-3">
                            <Pencil />
                        </p>
                        </Link>
                        <DeleteDialog id={subject.id} action={deleteSubject} />
                        </>
                    )}
                <button className="btn-primary mx-2 p-3">
                  <Link href={isTeacher ? `/teacher/tasks/create?subjectId=${subject.id}` : `/admin/tasks/create-task?subjectId=${subject.id}`}>
                  <Plus />
                  </Link>
                </button>
              </div>
              </div>
            <CollapsibleContent>
            {subject.tasks.length === 0 && (
                <div className="py-8 text-center">
                    <p className="hero-text">No tasks yet. Create your first task!</p>
                </div>
            )}
              {subject.tasks.map((task) => (
                <Collapsible
                  key={task.id}
                  className="border-rounded border-2 py-2 my-2 bg-white mx-5"
                >
                <div className="flex justify-between w-full">
                  <CollapsibleTrigger className="flex justify-between w-full ">
                    <div className="flex flex-row items-center space-x-2 px-5">
                      <ChevronDown />
                      <Image
                        src={task.image}
                        alt={task.title}
                        width={50}
                        height={50}
                        className="border-rounded"
                      />
                      <div className="flex flex-col">
                        <h2 className="hero-title text-2xl m-0 flex justify-start">
                          {task.title}
                        </h2>
                        <p className="hero-text text-sm m-0">
                          {task.description}
                        </p>
                      </div>
                      <div className="flex px-4">
                        <p className="badge mr-3">{task.difficulty}</p>
                        <p className="badge">{task.ageGroup}</p>
                      </div>
                    </div>
                  </CollapsibleTrigger>
                  <Collapsible className="m-4">
                      <CollapsibleTrigger className="flex w-full" >
                        <EllipsisVertical />
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <div className="px-5 flex w-full">
                          <Link href={isTeacher ? `/teacher/tasks/${task.id}` : `/admin/tasks/update-task/${task.id}`}>
                            <p className="btn-secondary p-3">
                              <Pencil />
                            </p>
                          </Link>
                          <DeleteDialog id={task.id} action={
                            isTeacher 
                            ? deleteTeacherTask
                            : deleteTask
                          } />
                          <button className="btn-primary mx-2 p-3">
                            <Link href={isTeacher ? `/teacher/questions/create?taskId=${task.id}` : `/admin/tasks/create-question?taskId=${task.id}`}>
                            <Plus />
                            </Link>
                          </button>
                          {isTeacher && (
                                <ShareTaskButton taskId={task.id} shareToken={task.shareToken} />
                            )}
                        </div>
                      </CollapsibleContent>
                    </Collapsible>
                  </div>
                  <CollapsibleContent className="w-full">
                    {task.questions.map((question) => (
                      <div
                        key={question.id}
                        className="flex border-rounded border-2 mx-5 my-4 justify-around bg-purple-50"
                      >
                        <p className="hero-title text-xl m-0 flex items-center px-5">
                          {" "}
                          {question.text}
                        </p>
                        {question.options.map((option) => (
                          <div key={option} className="flex flex-row m-0">
                            <p
                              className={cn(
                                option === question.correctAnswer
                                  ? "badge my-2 text-mint"
                                  : "badge my-2",
                              )}
                            >
                              {option}
                            </p>
                          </div>
                        ))}
                        <div className="flex items-center ">
                          <Link href={isTeacher ? `/teacher/questions/${question.id}` : `/admin/tasks/update-question/${question.id}`}>
                            <p className="btn-secondary p-3">
                              <Pencil />
                            </p>
                          </Link>
                          <DeleteDialog
                            id={question.id}
                            action={isTeacher
                                ? deleteTeacherQuestion
                                : deleteQuestion
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </CollapsibleContent>
                </Collapsible>
              ))}
            </CollapsibleContent>
          </Collapsible>
        ))}
      </div>
    </div>
  );
}
 
export default TasksManagement;