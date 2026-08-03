export const WORKFLOW_ROUTES = {
  connect: "/connection",
  import: "/init",
  review: "/review",
  copy: "/copy",
  export: "/export",
} as const;

export type WorkflowStep = keyof typeof WORKFLOW_ROUTES;
export type WorkflowPath = (typeof WORKFLOW_ROUTES)[WorkflowStep];

const PATH_TO_STEP = Object.fromEntries(
  Object.entries(WORKFLOW_ROUTES).map(([step, path]) => [path, step]),
) as Record<WorkflowPath, WorkflowStep>;

export function workflowStepFromPathname(pathname: string): WorkflowStep {
  return PATH_TO_STEP[pathname as WorkflowPath] ?? "connect";
}

export type WorkflowGuard = {
  destination: WorkflowPath;
  title: string;
  description: string;
  actionLabel: string;
};

const NEW_SESSION_EXPLANATION = "直接访问或刷新页面会开启一个新的内存会话，之前选择的文件夹不会被保留。";

export function getWorkflowGuard(
  step: WorkflowStep,
  state: { itemCount: number; readyItemCount: number },
): WorkflowGuard | null {
  if (step === "review" && state.itemCount === 0) {
    return {
      destination: WORKFLOW_ROUTES.import,
      title: "还没有可确认的商品",
      description: `${NEW_SESSION_EXPLANATION} 请先选择商品文件夹并完成分析。`,
      actionLabel: "前往导入商品",
    };
  }

  if (step === "copy") {
    if (state.itemCount === 0) {
      return {
        destination: WORKFLOW_ROUTES.import,
        title: "还没有可生成文案的商品",
        description: `${NEW_SESSION_EXPLANATION} 请先选择商品文件夹并完成分析。`,
        actionLabel: "前往导入商品",
      };
    }
    if (state.readyItemCount === 0) {
      return {
        destination: WORKFLOW_ROUTES.review,
        title: "商品尚未准备好生成文案",
        description: `${NEW_SESSION_EXPLANATION} 当前会话中的商品仍需确认身份、价格和成色。`,
        actionLabel: "前往确认商品",
      };
    }
  }

  if (step === "export" && state.itemCount === 0) {
    return {
      destination: WORKFLOW_ROUTES.import,
      title: "还没有可导出的商品",
      description: `${NEW_SESSION_EXPLANATION} 请先选择商品文件夹并完成分析。`,
      actionLabel: "前往导入商品",
    };
  }

  return null;
}
