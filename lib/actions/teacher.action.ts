"use server";

import { randomUUID } from "node:crypto";
import { requireTeacher } from "../guards/teacher.guards";
import { prisma } from "../prisma";
import z from "zod";
import { insertQuestionSchema, insertTasksSchema, updateQuestionSchema, updateTasksSchema } from "../validators";
import { revalidatePath } from "next/cache";
import { formatError } from "../format-error";

export async function getTeacherSubjects() {
  const teacher = await requireTeacher();

  return await prisma.subject.findMany({
    include: {
      tasks: {
        where: {
          teacherId: teacher.id,
        },
        include: {
          questions: true,
        },
      },
    },
  });
}

export async function shareTeacherTask(taskId: string) {
    const teacher = await requireTeacher();

    const task = await prisma.task.findFirst({
        where: {
            id: taskId,
            teacherId: teacher.id
        },
    });

    if(!task) {
        throw new Error("Task not found")
    }

    if(task.shareToken) {
        return task.shareToken
    }

    const updatedTask = await prisma.task.update({
        where: {
            id: taskId,
            teacherId: teacher.id,
        },
        data: {
            shareToken: randomUUID(),
        },
    });

    return updatedTask.shareToken!;
}

export async function createTeacherTask(data: z.infer<typeof insertTasksSchema>) {
    try {
        const teacher = await requireTeacher();

        const task = insertTasksSchema.parse(data);

        await prisma.task.create({
            data: {
                ...task,
                teacherId: teacher.id
            },
        });

        revalidatePath('/teacher');

        return {
            success: true,
            message: 'Task created successfully'
        };

    } catch (error) {
        return {
            success: false,
            message: formatError(error)
        }
    }
}

export async function updateTeacherTask(data: z.infer<typeof updateTasksSchema> & {
    id: string
}) {
    try {
        const teacher = await requireTeacher();
        const task = updateTasksSchema.parse(data);

        const taskExists = await prisma.task.findFirst({
            where: {
                id: data.id,
                teacherId: teacher.id
            }
        });

        if(!taskExists) throw new Error('Task not found');

        await prisma.task.update({
            where: {
                id: task.id,
                teacherId: teacher.id
            },
            data: {
                title: task.title,
                description: task.description,
                image: task.image,
                difficulty: task.difficulty,
                ageGroup: task.ageGroup,
                subjectId: task.subjectId,
            },
        });

        revalidatePath('/teacher/subjects');

        return {
            success: true,
            message: 'Task updated successfully'
        }

    } catch (error) {
        return {
        success: false,
        message: formatError(error)
     }  
    }
}

export async function deleteTeacherTask(taskId: string) {
    try {
        const teacher = await requireTeacher();

        await prisma.task.delete({
            where: {
                id: taskId,
                teacherId: teacher.id
            },
        });

        revalidatePath('/teacher/subjects');

        return {
            success: true,
            message: 'Task deleted successfully'
        }

    } catch (error) {
        return {
            success: false,
            message: formatError(error)
        }
    }
}

export async function createTeacherQuestion(data: z.infer<typeof insertQuestionSchema>) {
    try {
        const teacher = await requireTeacher();

        const question = insertQuestionSchema.parse(data);

        const task = await prisma.task.findFirst({
            where: {
                id: question.taskId,
                teacherId: teacher.id
            },
        });

        if(!task) throw new Error("Task not found");

        await prisma.question.create({
            data: {
                text: question.text,
                options: question.options,
                correctAnswer: question.correctAnswer,
                taskId: task.id
            },
        });

        revalidatePath('/teacher/subjects');

        return {
            success: true,
            message: "Question created successfully"
        }

    } catch (error) {
        return {
            success: false,
            message: formatError(error)
        }
    }
}

export async function updateTeacherQuestion(
  data: z.infer<typeof updateQuestionSchema>
) {
  try {
    const teacher = await requireTeacher();

    const question = updateQuestionSchema.parse(data);

    await prisma.question.update({
      where: {
        id: question.id,
        task: {
          teacherId: teacher.id,
        },
      },
      data: {
        text: question.text,
        options: question.options,
        correctAnswer: question.correctAnswer,
      },
    });

    revalidatePath("/teacher/subjects");

    return {
      success: true,
      message: "Question updated successfully",
    };
  } catch (error) {
    return {
      success: false,
      message: formatError(error),
    };
  }
}

export async function deleteTeacherQuestion(
  questionId: string
) {
  try {
    const teacher = await requireTeacher();

    await prisma.question.delete({
      where: {
        id: questionId,
        task: {
          teacherId: teacher.id,
        },
      },
    });

    revalidatePath("/teacher/subjects");

    return {
      success: true,
      message: "Question deleted successfully",
    };
  } catch (error) {
    return {
      success: false,
      message: formatError(error),
    };
  }
}

export async function getTeacherTaskById(taskId: string) {
    const teacher = await requireTeacher();

    return await prisma.task.findFirst({
        where: {
            id: taskId,
            teacherId: teacher.id
        }
    })
}


