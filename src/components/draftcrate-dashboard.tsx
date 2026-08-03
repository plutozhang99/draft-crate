"use client";

import { createContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { buttonVariants } from "@heroui/styles";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Chip,
  Drawer,
  Dropdown,
  Input,
  Label,
  ListBox,
  ProgressBar,
  Select,
  Separator,
  Skeleton,
  Spinner,
  Table,
  Tabs,
  TextArea,
  TextField,
  useOverlayState,
} from "@heroui/react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FolderOpen,
  Gauge,
  ImageIcon,
  Info,
  Languages,
  LayoutDashboard,
  LoaderCircle,
  LogIn,
  LogOut,
  Menu as MenuIcon,
  MessageCircle,
  PackageCheck,
  PanelLeftClose,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Tag,
  TriangleAlert,
  Upload,
  WandSparkles,
  X,
} from "lucide-react";
import type {
  ApiResponse,
  Condition,
  CopyVersion,
  ListingItem,
  MarketplaceComparable,
  Platform,
  PricingGoal,
  ProjectSettings,
  WechatScene,
} from "@/lib/contracts";
import { CONDITIONS, isBaseReady } from "@/lib/contracts";
import { getExportDownloadFilename } from "@/lib/export/download-filename";
import BlurText from "@/components/react-bits/blur-text";
import CountUp from "@/components/react-bits/count-up";
import {
  getWorkflowGuard,
  workflowStepFromPathname,
  WORKFLOW_ROUTES,
  type WorkflowStep,
} from "@/lib/workflow-routes";

type Step = WorkflowStep;
type ReviewFilter = "attention" | "warning" | "ready" | "all";
type ItemKey = string | number;
type Notice = { tone: "success" | "danger" | "warning" | "accent"; message: string };

type AuthStatus = {
  authenticated?: boolean;
  connected?: boolean;
  requiresOpenaiAuth?: boolean;
  email?: string;
  accountLabel?: string;
  label?: string;
};

type ModelOption = {
  id: string;
  displayName: string;
  description?: string;
  isDefault: boolean;
  supportedReasoningEfforts: Array<{ reasoningEffort: string; description: string }>;
  defaultReasoningEffort: string;
};

type ModelListResponse = { models: ModelOption[] };
type UIProjectSettings = ProjectSettings & { model?: string; reasoningEffort?: string };

const STEPS: Array<{ id: Step; label: string; caption: string; icon: typeof Box }> = [
  { id: "connect", label: "连接 OpenAI", caption: "安全登录", icon: ShieldCheck },
  { id: "import", label: "导入商品", caption: "读取文件夹", icon: FolderOpen },
  { id: "review", label: "确认商品", caption: "异常优先", icon: ClipboardCheck },
  { id: "copy", label: "生成文案", caption: "四个平台", icon: WandSparkles },
  { id: "export", label: "导出文件", caption: "上传包", icon: FileArchive },
];

const DEFAULT_SETTINGS: ProjectSettings = {
  city: "Toronto",
  region: "Ontario",
  country: "Canada",
  currency: "CAD",
  radiusKm: 25,
  pricingGoal: "balanced",
  platforms: ["facebook", "kijiji", "xiaohongshu", "wechat"],
  wechatScene: "group",
};

const PLATFORM_LABELS: Record<Platform, string> = {
  facebook: "Facebook",
  kijiji: "Kijiji",
  xiaohongshu: "小红书",
  wechat: "微信",
};

const PLATFORM_ICONS: Record<Platform, typeof Box> = {
  facebook: LayoutDashboard,
  kijiji: Tag,
  xiaohongshu: Languages,
  wechat: MessageCircle,
};

const PLATFORM_EXPORT_DETAILS: Record<Platform, string> = {
  facebook: "XLSX 批次",
  kijiji: "CSV 草稿",
  xiaohongshu: "Markdown 草稿",
  wechat: "Markdown 草稿",
};

const thumbPalettes = [
  ["#ddeee7", "#87a99b"],
  ["#e9e4db", "#b29d7e"],
  ["#dce5ef", "#768ba7"],
  ["#ece2dd", "#b98b78"],
  ["#e4e5dc", "#91967c"],
  ["#e4deeb", "#8f7da3"],
];

function apiMessage(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object" && "error" in payload) {
    const error = (payload as { error?: unknown }).error;
    if (typeof error === "string") return error;
    if (error && typeof error === "object" && "message" in error) {
      const message = (error as { message?: unknown }).message;
      if (typeof message === "string") return message;
    }
  }
  return fallback;
}

async function requestApi<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : "无法连接本地服务。", { cause: error });
  }

  const contentType = response.headers.get("content-type") ?? "";
  const payload: unknown = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    throw new Error(apiMessage(payload, `${response.status} ${response.statusText}`));
  }

  if (payload && typeof payload === "object" && "ok" in payload) {
    const wrapped = payload as ApiResponse<T>;
    if (!wrapped.ok) throw new Error(wrapped.error.message);
    return wrapped.data;
  }

  return payload as T;
}

function itemIssues(item: ListingItem) {
  const issues: string[] = [];
  if (item.analysisStatus === "failed") issues.push(item.analysisError ?? "分析失败");
  if (!item.identityConfirmed) issues.push("确认商品身份");
  if (!item.priceConfirmed) issues.push(item.price == null ? "补充价格" : "确认价格");
  if (!item.conditionConfirmed) issues.push("确认成色");
  if (item.research.status === "insufficient") issues.push("市场样本不足");
  return issues;
}

function isWarning(item: ListingItem) {
  return item.warnings.length > 0 || item.research.status === "insufficient";
}

function priority(item: ListingItem) {
  if (item.analysisStatus === "failed") return 0;
  if (!item.identityConfirmed) return 1;
  if (!item.priceConfirmed || !item.conditionConfirmed) return 2;
  if (isWarning(item)) return 3;
  return 4;
}

function confidenceLabel(value: ListingItem["identityConfidence"]) {
  return value === "high" ? "高" : value === "medium" ? "中" : "低";
}

function CopyButton({ value, label = "复制" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }
  return (
    <Button size="sm" variant="secondary" onPress={copy}>
      {copied ? <Check aria-hidden size={15} /> : <Copy aria-hidden size={15} />}
      {copied ? "已复制" : label}
    </Button>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: typeof Box;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="empty-state">
      <Card.Content>
        <span className="empty-state__icon"><Icon aria-hidden size={25} /></span>
        <h3>{title}</h3>
        <p>{description}</p>
        {action}
      </Card.Content>
    </Card>
  );
}

export const WorkflowSessionContext = createContext<{
  step: WorkflowStep;
  itemCount: number;
} | null>(null);

export function WorkflowProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const step = workflowStepFromPathname(pathname);
  const [items, setItems] = useState<ListingItem[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<Set<ItemKey>>(new Set());
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("attention");
  const [search, setSearch] = useState("");
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [activePlatform, setActivePlatform] = useState<Platform>("facebook");
  const [copyItemId, setCopyItemId] = useState<string>("");
  const [settings, setSettings] = useState<UIProjectSettings>({ ...DEFAULT_SETTINGS });
  const [folderName, setFolderName] = useState("尚未选择文件夹");
  const [auth, setAuth] = useState<AuthStatus>({ connected: false });
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [lastAuth, setLastAuth] = useState<{ url?: string; userCode?: string } | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [undoItems, setUndoItems] = useState<ListingItem[] | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const drawerState = useOverlayState({
    onOpenChange(isOpen) {
      if (!isOpen) setSelectedItemId(null);
    },
  });

  const counts = useMemo(() => {
    const attention = items.filter((item) => !item.excluded && !isBaseReady(item)).length;
    const warning = items.filter((item) => !item.excluded && isWarning(item)).length;
    const ready = items.filter((item) => !item.excluded && isBaseReady(item)).length;
    return { attention, warning, ready, total: items.length };
  }, [items]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return [...items]
      .filter((item) => {
        if (reviewFilter === "attention" && (item.excluded || isBaseReady(item))) return false;
        if (reviewFilter === "warning" && (item.excluded || !isWarning(item))) return false;
        if (reviewFilter === "ready" && (item.excluded || !isBaseReady(item))) return false;
        if (!query) return true;
        return `${item.title} ${item.folderName} ${item.brand ?? ""} ${item.model ?? ""}`
          .toLocaleLowerCase()
          .includes(query);
      })
      .sort((a, b) => priority(a) - priority(b) || a.folderName.localeCompare(b.folderName));
  }, [items, reviewFilter, search]);

  const selectedItems = useMemo(() => {
    if (selectedKeys.has("all")) return filteredItems;
    return items.filter((item) => selectedKeys.has(item.id));
  }, [filteredItems, items, selectedKeys]);

  const selectedItem = items.find((item) => item.id === selectedItemId) ?? null;
  const readyItems = items.filter((item) => !item.excluded && isBaseReady(item));
  const copyItem = readyItems.find((item) => item.id === copyItemId) ?? readyItems[0];
  const guard = getWorkflowGuard(step, {
    itemCount: items.length,
    readyItemCount: readyItems.length,
  });

  function navigate(nextStep: WorkflowStep) {
    router.push(WORKFLOW_ROUTES[nextStep]);
  }

  useEffect(() => {
    void loadAuthStatus();
  }, []);

  const modelsUsable = Boolean(
    auth.connected || auth.authenticated || auth.requiresOpenaiAuth === false,
  );

  useEffect(() => {
    if (!modelsUsable) {
      setModels([]);
      setModelsLoading(false);
      setModelsError(null);
      return;
    }
    let cancelled = false;
    setModelsLoading(true);
    setModelsError(null);
    requestApi<ModelListResponse>("/api/models", { cache: "no-store" })
      .then(({ models: availableModels }) => {
        if (cancelled) return;
        setModels(availableModels);
        setSettings((current) => {
          const selectedModel =
            availableModels.find((model) => model.id === current.model) ??
            availableModels.find((model) => model.isDefault) ??
            availableModels[0];
          if (!selectedModel) return current;
          const supportsCurrentEffort = selectedModel.supportedReasoningEfforts.some(
            (effort) => effort.reasoningEffort === current.reasoningEffort,
          );
          return {
            ...current,
            model: selectedModel.id,
            reasoningEffort: supportsCurrentEffort
              ? current.reasoningEffort
              : selectedModel.defaultReasoningEffort,
          };
        });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setModels([]);
          setModelsError(error instanceof Error ? error.message : "无法读取可用模型。");
        }
      })
      .finally(() => {
        if (!cancelled) setModelsLoading(false);
      });
    return () => { cancelled = true; };
  }, [modelsUsable]);

  function selectModel(modelId: string) {
    const model = models.find((candidate) => candidate.id === modelId);
    if (!model) return;
    setSettings((current) => ({
      ...current,
      model: model.id,
      reasoningEffort: model.supportedReasoningEfforts.some(
        (effort) => effort.reasoningEffort === current.reasoningEffort,
      )
        ? current.reasoningEffort
        : model.defaultReasoningEffort,
    }));
  }

  async function loadAuthStatus() {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const status = await requestApi<AuthStatus>("/api/auth/status", { cache: "no-store" });
      setAuth(status);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "无法读取登录状态。");
    } finally {
      setAuthLoading(false);
    }
  }

  async function authenticate(endpoint: "/api/auth/browser" | "/api/auth/device") {
    const popup = window.open("about:blank", "_blank");
    setWorking(endpoint);
    setAuthError(null);
    setLastAuth(null);
    try {
      const result = await requestApi<{ verificationUrl?: string; url?: string; userCode?: string }>(
        endpoint,
        { method: "POST" },
      );
      const url = result.verificationUrl ?? result.url;
      setLastAuth({ url, userCode: result.userCode });
      if (url && popup) popup.location.replace(url);
      else popup?.close();
      setNotice({
        tone: "accent",
        message: result.userCode
          ? `设备授权码：${result.userCode}。完成授权后点击“刷新状态”。`
          : "已在浏览器打开 OpenAI 授权页。完成后点击“刷新状态”。",
      });
    } catch (error) {
      popup?.close();
      setAuthError(error instanceof Error ? error.message : "登录启动失败。");
    } finally {
      setWorking(null);
    }
  }

  async function logout() {
    setWorking("logout");
    try {
      await requestApi("/api/auth/logout", { method: "POST" });
      setAuth({ connected: false, authenticated: false });
      setNotice({ tone: "success", message: "已断开 OpenAI 账户。" });
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "退出失败。");
    } finally {
      setWorking(null);
    }
  }

  function openItem(item: ListingItem) {
    setSelectedItemId(item.id);
    drawerState.open();
  }

  function updateItem(id: string, patch: Partial<ListingItem>) {
    setItems((current) =>
      current.map((item) => {
        if (item.id !== id) return item;
        const changesBase =
          "title" in patch ||
          "description" in patch ||
          "category" in patch ||
          "price" in patch ||
          "condition" in patch ||
          "identityConfirmed" in patch ||
          "priceConfirmed" in patch ||
          "conditionConfirmed" in patch;
        const copy = changesBase
          ? Object.fromEntries(
              Object.entries(item.copy).map(([platform, state]) => [
                platform,
                state.status === "ready" ? { ...state, status: "stale" as const } : state,
              ]),
            ) as ListingItem["copy"]
          : item.copy;
        return { ...item, ...patch, copy };
      }),
    );
  }

  function confirmSelected(type: "price" | "condition" | "both") {
    if (!selectedItems.length) return;
    const before = structuredClone(items);
    setItems((current) =>
      current.map((item) => {
        if (!selectedItems.some((selected) => selected.id === item.id)) return item;
        if (item.analysisStatus === "failed" || !item.identityConfirmed) return item;
        const patch: Partial<ListingItem> = {};
        if (type !== "condition" && (item.price != null || item.suggestedPrice != null)) {
          patch.price = item.price ?? item.suggestedPrice;
          patch.priceConfirmed = true;
        }
        if (type !== "price" && (item.condition || item.suggestedCondition)) {
          patch.condition = item.condition ?? item.suggestedCondition;
          patch.conditionConfirmed = true;
        }
        return { ...item, ...patch };
      }),
    );
    setNotice({
      tone: "success",
      message: `已按各自 AI 建议更新 ${selectedItems.length} 件商品。`,
    });
    setUndoItems(before);
    setSelectedKeys(new Set());
  }

  function undoLast() {
    if (undoItems) {
      setItems(undoItems);
      setUndoItems(null);
      setNotice({ tone: "accent", message: "已撤销上一次批量修改。" });
    }
  }

  async function analyzeFolder(files: FileList | null) {
    if (!files?.length) return;
    const firstPath = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath;
    setFolderName(firstPath?.split("/")[0] || "selected-folder");
    router.push(WORKFLOW_ROUTES.import);
    setUndoItems(null);
    setIsAnalyzing(true);
    setAnalysisProgress(12);
    setNotice(null);

    const form = new FormData();
    Array.from(files).forEach((file) => form.append("files", file, (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name));
    form.append("settings", JSON.stringify(settings));
    if (settings.model) form.append("model", settings.model);
    if (settings.reasoningEffort) form.append("reasoningEffort", settings.reasoningEffort);

    const timer = window.setInterval(() => setAnalysisProgress((value) => Math.min(value + 7, 86)), 550);
    try {
      const result = await requestApi<
        | {
            items?: ListingItem[];
            summary?: { total: number; succeeded: number; failed: number };
            ignoredFiles?: string[];
          }
        | ListingItem[]
      >("/api/items/analyze", {
        method: "POST",
        body: form,
      });
      const nextItems = Array.isArray(result) ? result : result.items;
      const summary = Array.isArray(result) ? undefined : result.summary;
      const ignoredCount = Array.isArray(result) ? 0 : (result.ignoredFiles?.length ?? 0);
      const ignoredMessage = ignoredCount > 0 ? `另忽略了 ${ignoredCount} 个无关文件。` : "";
      if (!nextItems?.length) throw new Error("分析完成，但没有返回可确认的商品。");
      setItems(nextItems);
      setAnalysisProgress(100);
      router.replace(WORKFLOW_ROUTES.review);
      setNotice(
        summary && summary.failed > 0
          ? {
              tone: "warning",
              message: `分析完成：成功 ${summary.succeeded} 件，失败 ${summary.failed} 件。失败商品已排在待处理队列最前。${ignoredMessage}`,
            }
          : {
              tone: "success",
              message: `已分析 ${summary?.succeeded ?? nextItems.length} 件商品。${ignoredMessage}`,
            },
      );
    } catch (error) {
      setNotice({ tone: "danger", message: error instanceof Error ? error.message : "分析失败。" });
    } finally {
      window.clearInterval(timer);
      setIsAnalyzing(false);
    }
  }

  function nextAttention() {
    if (!selectedItem) return;
    const queue = items.filter((item) => !item.excluded && !isBaseReady(item));
    const currentIndex = queue.findIndex((item) => item.id === selectedItem.id);
    const next = queue[currentIndex + 1] ?? queue[0];
    if (next && next.id !== selectedItem.id) setSelectedItemId(next.id);
    else drawerState.close();
  }

  async function regenerateCopy(item: ListingItem, platform: Platform) {
    setUndoItems(null);
    setWorking(`copy-${item.id}-${platform}`);
    const previousVersion =
      item.copy[platform].versions.find((version) => version.current) ??
      item.copy[platform].versions.at(-1);
    updateItem(item.id, {
      copy: { ...item.copy, [platform]: { ...item.copy[platform], status: "generating" } },
    });
    try {
      const result = await requestApi<{ version?: CopyVersion } | CopyVersion>("/api/copy/regenerate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          itemId: item.id,
          platform,
          item,
          pricingGoal: settings.pricingGoal,
          model: settings.model,
          reasoningEffort: settings.reasoningEffort,
          wechatScene: platform === "wechat" ? settings.wechatScene : undefined,
          previousCopy: previousVersion
            ? {
                title: previousVersion.title,
                body: previousVersion.body,
                hashtags: previousVersion.hashtags,
              }
            : undefined,
        }),
      });
      const version = "version" in result && result.version ? result.version : (result as CopyVersion);
      setItems((current) =>
        current.map((candidate) => {
          if (candidate.id !== item.id) return candidate;
          const previous = candidate.copy[platform].versions.map((entry) => ({ ...entry, current: false }));
          return {
            ...candidate,
            copy: {
              ...candidate.copy,
              [platform]: { status: "ready", versions: [...previous, { ...version, current: true }] },
            },
          };
        }),
      );
      setNotice({ tone: "success", message: `${PLATFORM_LABELS[platform]} 新版本已生成，旧版本仍然保留。` });
    } catch (error) {
      setItems((current) =>
        current.map((candidate) =>
          candidate.id === item.id
            ? {
                ...candidate,
                copy: {
                  ...candidate.copy,
                  [platform]: {
                    ...candidate.copy[platform],
                    status: "failed",
                    error: error instanceof Error ? error.message : "生成失败。",
                  },
                },
              }
            : candidate,
        ),
      );
      setNotice({ tone: "danger", message: error instanceof Error ? error.message : "文案生成失败。" });
    } finally {
      setWorking(null);
    }
  }

  function activateCopyVersion(itemId: string, platform: Platform, versionId: string) {
    setItems((current) =>
      current.map((item) =>
        item.id === itemId
          ? {
              ...item,
              copy: {
                ...item.copy,
                [platform]: {
                  ...item.copy[platform],
                  versions: item.copy[platform].versions.map((version) => ({
                    ...version,
                    current: version.id === versionId,
                  })),
                },
              },
            }
          : item,
      ),
    );
    setNotice({ tone: "success", message: "已切换当前采用的文案版本。" });
  }

  async function exportPackage() {
    setUndoItems(null);
    setWorking("export");
    try {
      const response = await fetch("/api/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          items: items.filter((item) => !item.excluded && isBaseReady(item)),
          platforms: settings.platforms,
          batchName: folderName,
          currency: settings.currency,
        }),
      });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        throw new Error(apiMessage(payload, `${response.status} ${response.statusText}`));
      }
      const blob = await response.blob();
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = getExportDownloadFilename(
        response.headers.get("content-disposition"),
      );
      anchor.click();
      URL.revokeObjectURL(href);
      setNotice({ tone: "success", message: "上传包已生成并开始下载。" });
    } catch (error) {
      setNotice({ tone: "danger", message: error instanceof Error ? error.message : "导出失败。" });
    } finally {
      setWorking(null);
    }
  }

  return (
    <WorkflowSessionContext.Provider value={{ step, itemCount: items.length }}>
    <div className="app-shell">
      <input
        ref={fileInput}
        className="visually-hidden"
        type="file"
        multiple
        // React does not expose the directory picker attribute yet.
        {...({ webkitdirectory: "", directory: "" } as React.InputHTMLAttributes<HTMLInputElement>)}
        onChange={(event) => void analyzeFolder(event.currentTarget.files)}
      />

      <aside className={`sidebar ${sidebarOpen ? "sidebar--open" : ""}`}>
        <div className="brand-lockup">
          <span className="brand-mark"><PackageCheck aria-hidden size={22} /></span>
          <div><strong>DraftCrate</strong><span>— Local listing studio</span></div>
          <Button className="sidebar-close" isIconOnly size="sm" variant="ghost" aria-label="关闭导航" onPress={() => setSidebarOpen(false)}>
            <PanelLeftClose aria-hidden size={18} />
          </Button>
        </div>
        <nav aria-label="工作流程" className="step-nav">
          {STEPS.map((entry, index) => {
            const Icon = entry.icon;
            const active = step === entry.id;
            const currentIndex = STEPS.findIndex((candidate) => candidate.id === step);
            const complete = index < currentIndex || (entry.id === "connect" && Boolean(auth.connected || auth.authenticated));
            return (
              <Button
                key={entry.id}
                className={`step-nav__item ${active ? "is-active" : ""}`}
                variant="ghost"
                onPress={() => { navigate(entry.id); setSidebarOpen(false); }}
              >
                <span className="step-nav__icon">{complete ? <Check aria-hidden size={16} /> : <Icon aria-hidden size={17} />}</span>
                <span className="step-nav__copy"><strong>{entry.label}</strong><small>{entry.caption}</small></span>
                {entry.id === "review" && counts.attention > 0 ? <Chip size="sm" color="warning">{counts.attention}</Chip> : null}
              </Button>
            );
          })}
        </nav>
        <Card className="privacy-card">
          <Card.Content>
            <ShieldCheck aria-hidden size={18} />
            <div><strong>只在本机运行</strong><p>照片与草稿不会存入云端数据库。</p></div>
          </Card.Content>
        </Card>
        <div className="sidebar-account">
          <span className={`status-dot ${auth.connected || auth.authenticated ? "is-online" : ""}`} />
          <div><strong>{auth.label || auth.accountLabel || auth.email || "未连接"}</strong><span>{auth.connected || auth.authenticated ? "OpenAI 已连接" : authError ? "连接需要处理" : "本地会话"}</span></div>
          <Button isIconOnly size="sm" variant="ghost" aria-label="连接设置" onPress={() => navigate("connect")}><Settings2 aria-hidden size={17} /></Button>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <Button className="mobile-menu" isIconOnly variant="ghost" aria-label="打开导航" onPress={() => setSidebarOpen(true)}><MenuIcon aria-hidden size={20} /></Button>
          <div className="topbar__project">
            <span className="eyebrow">当前文件夹</span>
            <div><FolderOpen aria-hidden size={16} /><strong>{folderName}</strong></div>
          </div>
          <div className="topbar__actions">
            {authLoading ? (
              <div className="model-switcher model-switcher--loading"><Spinner size="sm" /><span>读取模型…</span></div>
            ) : modelsUsable ? (
              <ModelControls
                compact
                models={models}
                loading={modelsLoading}
                error={modelsError}
                settings={settings}
                onModel={selectModel}
                onEffort={(reasoningEffort) => setSettings((current) => ({ ...current, reasoningEffort }))}
              />
            ) : (
              <Button className="connect-cta" size="sm" variant="secondary" onPress={() => navigate("connect")}>
                <LogIn aria-hidden size={15} />连接 OpenAI
              </Button>
            )}
            <Button className="folder-change" size="sm" variant="secondary" onPress={() => fileInput.current?.click()}><Upload aria-hidden size={15} />更换文件夹</Button>
          </div>
        </header>

        <div className="page-frame">
          {notice ? (
            <Alert className="notice" status={notice.tone}>
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{notice.message}</Alert.Title>
              </Alert.Content>
              {notice.tone === "success" && undoItems ? (
                <Button size="sm" variant="ghost" onPress={undoLast}><RotateCcw aria-hidden size={14} />撤销</Button>
              ) : null}
              <Button isIconOnly size="sm" variant="ghost" aria-label="关闭提示" onPress={() => setNotice(null)}><X aria-hidden size={15} /></Button>
            </Alert>
          ) : null}

          {guard ? (
            <section>
              <PageHeading eyebrow="需要先完成前一步" title={guard.title} description={guard.description} />
              <EmptyState
                icon={FolderOpen}
                title={guard.title}
                description={guard.description}
                action={<Button onPress={() => router.push(guard.destination)}>{guard.actionLabel}<ArrowRight aria-hidden size={16} /></Button>}
              />
            </section>
          ) : null}

          {!guard && step === "connect" ? (
            <ConnectView
              auth={auth}
              loading={authLoading}
              error={authError}
              working={working}
              lastAuth={lastAuth}
              onBrowser={() => void authenticate("/api/auth/browser")}
              onDevice={() => void authenticate("/api/auth/device")}
              onRefresh={() => void loadAuthStatus()}
              onLogout={() => void logout()}
              onContinue={() => navigate("import")}
            />
          ) : null}

          {!guard && step === "import" ? (
            <ImportView
              isAnalyzing={isAnalyzing}
              progress={analysisProgress}
              folderName={folderName}
              settings={settings}
              models={models}
              modelsUsable={modelsUsable}
              modelsLoading={modelsLoading}
              modelsError={modelsError}
              onModel={selectModel}
              onConnect={() => navigate("connect")}
              onSettingsChange={(next) => {
                setSettings(next);
                if (!next.platforms.includes(activePlatform)) setActivePlatform(next.platforms[0]);
              }}
              onChoose={() => fileInput.current?.click()}
            />
          ) : null}

          {!guard && step === "review" ? (
            <ReviewView
              items={filteredItems}
              counts={counts}
              filter={reviewFilter}
              search={search}
              selectedKeys={selectedKeys}
              selectedCount={selectedItems.length}
              onFilter={setReviewFilter}
              onSearch={setSearch}
              onSelectionChange={setSelectedKeys}
              onOpen={openItem}
              onConfirm={confirmSelected}
              onClearSelection={() => setSelectedKeys(new Set())}
              onContinue={() => navigate("copy")}
            />
          ) : null}

          {!guard && step === "copy" ? (
            <CopyView
              items={items}
              item={copyItem}
              platform={activePlatform}
              platforms={settings.platforms}
              city={settings.city}
              wechatScene={settings.wechatScene}
              working={working}
              onPlatform={setActivePlatform}
              onItem={setCopyItemId}
              onWechatScene={(scene) => {
                setSettings((current) => ({ ...current, wechatScene: scene }));
                if (copyItem?.copy.wechat.status === "ready") {
                  updateItem(copyItem.id, { copy: { ...copyItem.copy, wechat: { ...copyItem.copy.wechat, status: "stale" } } });
                }
              }}
              onRegenerate={(target, platform) => void regenerateCopy(target, platform)}
              onActivateVersion={activateCopyVersion}
              onContinue={() => navigate("export")}
            />
          ) : null}

          {!guard && step === "export" ? (
            <ExportView items={items} platforms={settings.platforms} working={working} onExport={() => void exportPackage()} onReview={() => navigate("review")} />
          ) : null}
        </div>
      </main>

      <ItemDrawer
        state={drawerState}
        item={selectedItem}
        currency={settings.currency}
        queue={items.filter((item) => !item.excluded && !isBaseReady(item))}
        onUpdate={updateItem}
        onNext={nextAttention}
      />
    </div>
    {children}
    </WorkflowSessionContext.Provider>
  );
}

function PageHeading({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: React.ReactNode }) {
  return (
    <div className="page-heading">
      <div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>
      {actions ? <div className="page-heading__actions">{actions}</div> : null}
    </div>
  );
}

function ConnectView({ auth, loading, error, working, lastAuth, onBrowser, onDevice, onRefresh, onLogout, onContinue }: {
  auth: AuthStatus; loading: boolean; error: string | null; working: string | null;
  lastAuth: { url?: string; userCode?: string } | null;
  onBrowser: () => void; onDevice: () => void; onRefresh: () => void; onLogout: () => void; onContinue: () => void;
}) {
  const connected = Boolean(auth.connected || auth.authenticated);
  return (
    <section>
      <PageHeading eyebrow="步骤 1 / 5" title="连接你的 OpenAI 账户" description="使用官方账户授权，由本地服务负责保持连接；应用不会展示或记录访问令牌。" />
      <div className="connect-grid">
        <Card className="connect-card">
          <Card.Header><span className="feature-icon"><Sparkles aria-hidden size={21} /></span><div><Card.Title>{connected ? "账户已连接" : "使用 ChatGPT 登录"}</Card.Title><Card.Description>{connected ? auth.accountLabel || auth.email || "认证可用" : "推荐方式，在浏览器中完成官方授权。"}</Card.Description></div></Card.Header>
          <Card.Content>
            {loading ? <div className="loading-row"><Spinner size="sm" />正在读取本地认证状态…</div> : null}
            {error ? <Alert status="danger"><Alert.Indicator /><Alert.Content><Alert.Title>认证服务返回错误</Alert.Title><Alert.Description>{error}</Alert.Description></Alert.Content></Alert> : null}
            {lastAuth ? <Alert status="accent"><Alert.Indicator /><Alert.Content><Alert.Title>{lastAuth.userCode ? `设备授权码：${lastAuth.userCode}` : "授权页面已准备好"}</Alert.Title><Alert.Description>若授权页面没有自动打开，请使用下面的备用入口。</Alert.Description></Alert.Content>{lastAuth.url ? <Button size="sm" variant="secondary" onPress={() => window.open(lastAuth.url, "_blank", "noopener,noreferrer")}><ExternalLink size={14} />打开授权页面</Button> : null}</Alert> : null}
            {connected ? (
              <div className="connected-panel"><BadgeCheck aria-hidden size={25} /><div><strong>已准备好使用 GPT</strong><p>后续识别、市场研究与文案生成会复用此连接。</p></div></div>
            ) : (
              <div className="auth-actions">
                <Button size="lg" onPress={onBrowser} isPending={working === "/api/auth/browser"}><LogIn aria-hidden size={17} />浏览器登录</Button>
                <Button size="lg" variant="secondary" onPress={onDevice} isPending={working === "/api/auth/device"}><ExternalLink aria-hidden size={17} />使用设备授权码</Button>
              </div>
            )}
          </Card.Content>
          <Card.Footer>
            {connected ? <><Button onPress={onContinue}>继续导入商品<ArrowRight aria-hidden size={16} /></Button><Button variant="ghost" onPress={onLogout} isPending={working === "logout"}><LogOut aria-hidden size={15} />断开账户</Button></> : <Button variant="ghost" onPress={onRefresh}><RefreshCw aria-hidden size={15} />刷新登录状态</Button>}
          </Card.Footer>
        </Card>
        <div className="trust-list">
          {[{ icon: ShieldCheck, title: "凭证由官方流程管理", text: "前端不会读取 Access Token 或 Refresh Token。" }, { icon: RefreshCw, title: "按需保持连接", text: "认证层在令牌失效前处理刷新。" }, { icon: Box, title: "本地工作区", text: "没有账户数据库，也不替你直接发布商品。" }].map(({ icon: Icon, title, text }) => <div className="trust-item" key={title}><span><Icon aria-hidden size={18} /></span><div><strong>{title}</strong><p>{text}</p></div></div>)}
        </div>
      </div>
    </section>
  );
}

function ModelControls({ compact = false, models, loading, error, settings, onModel, onEffort }: {
  compact?: boolean;
  models: ModelOption[];
  loading: boolean;
  error: string | null;
  settings: UIProjectSettings;
  onModel: (model: string) => void;
  onEffort: (effort: string) => void;
}) {
  const selectedModel = models.find((model) => model.id === settings.model);
  const efforts = selectedModel?.supportedReasoningEfforts ?? [];

  if (loading) return <div className={`model-switcher ${compact ? "model-switcher--compact" : ""}`}><Spinner size="sm" /><span>正在读取可用模型…</span></div>;
  if (error) return <div className={`model-switcher__status model-switcher__status--error`}><AlertCircle aria-hidden size={14} /><span>{error}</span></div>;
  if (!models.length) return <div className="model-switcher__status"><Info aria-hidden size={14} /><span>当前账户没有可用模型。</span></div>;

  return (
    <div className={`model-switcher ${compact ? "model-switcher--compact" : "model-switcher--settings"}`}>
      <Select
        className="model-select"
        selectedKey={settings.model ?? null}
        onSelectionChange={(key) => onModel(String(key))}
        aria-label="AI 模型"
      >
        {!compact ? <Label>模型</Label> : null}
        <Select.Trigger className={compact ? "compact-select__trigger" : undefined}>
          {compact ? (
            <Select.Value className="compact-select__value">{({ selectedText }) => selectedText}</Select.Value>
          ) : <Select.Value />}
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover><ListBox>
          {models.map((model) => (
            <ListBox.Item key={model.id} id={model.id} textValue={model.displayName}>
              <div className="model-option"><strong>{model.displayName}</strong>{model.description ? <small>{model.description}</small> : null}</div>
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox></Select.Popover>
      </Select>
      <Select
        className="effort-select"
        selectedKey={settings.reasoningEffort ?? null}
        onSelectionChange={(key) => onEffort(String(key))}
        aria-label="推理强度"
        isDisabled={!efforts.length}
      >
        {!compact ? <Label>推理强度</Label> : null}
        <Select.Trigger className={compact ? "compact-select__trigger" : undefined}>
          {compact ? (
            <Select.Value className="compact-select__value">{({ selectedText }) => selectedText}</Select.Value>
          ) : <Select.Value />}
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover><ListBox>
          {efforts.map((effort) => (
            <ListBox.Item key={effort.reasoningEffort} id={effort.reasoningEffort} textValue={effort.reasoningEffort}>
              <div className="model-option"><strong>{effort.reasoningEffort}</strong>{effort.description ? <small>{effort.description}</small> : null}</div>
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox></Select.Popover>
      </Select>
    </div>
  );
}

function ImportView({ isAnalyzing, progress, folderName, settings, models, modelsUsable, modelsLoading, modelsError, onModel, onConnect, onSettingsChange, onChoose }: {
  isAnalyzing: boolean; progress: number; folderName: string;
  settings: UIProjectSettings; models: ModelOption[]; modelsUsable: boolean; modelsLoading: boolean; modelsError: string | null;
  onModel: (model: string) => void; onConnect: () => void; onSettingsChange: (settings: UIProjectSettings) => void;
  onChoose: () => void;
}) {
  function togglePlatform(platform: Platform, selected: boolean) {
    const next = selected
      ? Array.from(new Set([...settings.platforms, platform]))
      : settings.platforms.filter((candidate) => candidate !== platform);
    if (next.length) onSettingsChange({ ...settings, platforms: next });
  }
  return (
    <section>
      <PageHeading eyebrow="步骤 2 / 5" title="导入一个整理好的商品文件夹" description="每个一级子文件夹代表一件商品；照片与可选的 item.md 放在同一子文件夹中。" />
      {isAnalyzing ? (
        <Card className="analysis-card">
          <Card.Content><div className="analysis-orbit"><LoaderCircle aria-hidden size={29} /></div><span className="eyebrow">正在处理 {folderName}</span><h2>AI 正在识别商品与市场信息</h2><p>{progress < 35 ? "读取商品照片和 item.md…" : progress < 72 ? "识别品牌、型号、成色与平台类目…" : "查找 Facebook 可比挂牌并整理异常队列…"}</p><ProgressBar value={progress} aria-label="分析进度" /><div className="analysis-meta"><span>{Math.round(progress)}%</span><span>已经完成的商品会保留</span></div></Card.Content>
        </Card>
      ) : (
        <div className="import-grid">
          <Card className="folder-drop-card">
            <Card.Content><span className="folder-hero"><FolderOpen aria-hidden size={34} /></span><BlurText text="选择商品根文件夹" words={["选择商品", "根文件夹"]} /><p>DraftCrate 会读取其中的一级子文件夹，不会移动或修改你的原始照片。</p><Button size="lg" onPress={onChoose}><FolderOpen aria-hidden size={18} />选择文件夹</Button></Card.Content>
          </Card>
          <div className="folder-example">
            <Card className="settings-panel">
              <Card.Header><div><Card.Title>本次出售设置</Card.Title><Card.Description>{settings.city}, {settings.region} · {settings.currency}</Card.Description></div></Card.Header>
              <Card.Content>
                <div className="model-settings">
                  <div className="model-settings__heading"><div><strong>AI 模型</strong><small>用于识别、研究和生成文案</small></div>{settings.model ? <Chip size="sm" color="success">已选择</Chip> : null}</div>
                  {modelsUsable ? (
                    <ModelControls
                      models={models}
                      loading={modelsLoading}
                      error={modelsError}
                      settings={settings}
                      onModel={onModel}
                      onEffort={(reasoningEffort) => onSettingsChange({ ...settings, reasoningEffort })}
                    />
                  ) : (
                    <div className="model-settings__connect"><span>连接账户后即可选择可用模型和推理强度。</span><Button size="sm" variant="secondary" onPress={onConnect}><LogIn size={14} />连接 OpenAI</Button></div>
                  )}
                </div>
                <div className="location-settings">
                  <TextField value={settings.city} onChange={(city) => onSettingsChange({ ...settings, city })}>
                    <Label>城市</Label><Input placeholder="Toronto" />
                  </TextField>
                  <TextField value={settings.region} onChange={(region) => onSettingsChange({ ...settings, region })}>
                    <Label>省 / 州</Label><Input placeholder="Ontario" />
                  </TextField>
                  <TextField value={settings.country} onChange={(country) => onSettingsChange({ ...settings, country })}>
                    <Label>国家</Label><Input placeholder="Canada" />
                  </TextField>
                  <TextField value={settings.currency} onChange={(currency) => onSettingsChange({ ...settings, currency: currency.toUpperCase().slice(0, 3) })}>
                    <Label>币种</Label><Input maxLength={3} placeholder="CAD" />
                  </TextField>
                  <TextField value={String(settings.radiusKm)} onChange={(radius) => onSettingsChange({ ...settings, radiusKm: Math.min(250, Math.max(1, Number(radius) || 1)) })}>
                    <Label>检索半径（km）</Label><Input type="number" min={1} max={250} inputMode="numeric" />
                  </TextField>
                </div>
                <Select
                  selectedKey={settings.pricingGoal}
                  onSelectionChange={(key) => onSettingsChange({ ...settings, pricingGoal: key as PricingGoal })}
                  aria-label="定价目标"
                >
                  <Label>定价目标</Label>
                  <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
                  <Select.Popover><ListBox>
                    <ListBox.Item id="fast" textValue="3 天快速出售">3 天快速出售<ListBox.ItemIndicator /></ListBox.Item>
                    <ListBox.Item id="balanced" textValue="7–14 天平衡">7–14 天平衡<ListBox.ItemIndicator /></ListBox.Item>
                    <ListBox.Item id="maximize" textValue="尽量卖高">尽量卖高<ListBox.ItemIndicator /></ListBox.Item>
                  </ListBox></Select.Popover>
                </Select>
                <div className="platform-picker">
                  <Label>生成平台（至少选择一个）</Label>
                  <div>{(Object.keys(PLATFORM_LABELS) as Platform[]).map((platform) => (
                    <Checkbox key={platform} isSelected={settings.platforms.includes(platform)} onChange={(selected) => togglePlatform(platform, selected)}>
                      <Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>
                      {PLATFORM_LABELS[platform]}
                    </Checkbox>
                  ))}</div>
                </div>
                {settings.platforms.includes("wechat") ? (
                  <Select selectedKey={settings.wechatScene} onSelectionChange={(key) => onSettingsChange({ ...settings, wechatScene: key as WechatScene })} aria-label="微信发布场景">
                    <Label>微信发布场景</Label>
                    <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
                    <Select.Popover><ListBox>
                      <ListBox.Item id="group" textValue="本地二手微信群">本地二手微信群<ListBox.ItemIndicator /></ListBox.Item>
                      <ListBox.Item id="moments" textValue="朋友圈">朋友圈<ListBox.ItemIndicator /></ListBox.Item>
                    </ListBox></Select.Popover>
                  </Select>
                ) : null}
              </Card.Content>
            </Card>
            <span className="eyebrow">目录示例</span>
            <Card><Card.Content><div className="tree-line tree-root"><FolderOpen size={16} /> moving-items/</div><div className="tree-line tree-child"><FolderOpen size={16} /> sony-headphones/</div><div className="tree-line tree-file"><FileImage size={15} /> 01.jpg</div><div className="tree-line tree-file"><FileImage size={15} /> 02.jpg</div><div className="tree-line tree-file"><FileSpreadsheet size={15} /> item.md <Chip size="sm">可选</Chip></div><div className="tree-line tree-child"><FolderOpen size={16} /> office-chair/</div></Card.Content></Card>
          </div>
        </div>
      )}
    </section>
  );
}

export function ReviewBulkConfirmDropdown({ onConfirm }: {
  onConfirm: (type: "price" | "condition" | "both") => void;
}) {
  return (
    <Dropdown>
      <Dropdown.Trigger className={buttonVariants({ size: "sm" })}>
        按 AI 建议确认<ChevronDown aria-hidden size={14} />
      </Dropdown.Trigger>
      <Dropdown.Popover><Dropdown.Menu aria-label="批量确认">
        <Dropdown.Item id="both" textValue="价格和成色" onAction={() => onConfirm("both")}><Label>确认价格与成色</Label></Dropdown.Item>
        <Dropdown.Item id="price" textValue="价格" onAction={() => onConfirm("price")}><Label>只确认价格</Label></Dropdown.Item>
        <Dropdown.Item id="condition" textValue="成色" onAction={() => onConfirm("condition")}><Label>只确认成色</Label></Dropdown.Item>
      </Dropdown.Menu></Dropdown.Popover>
    </Dropdown>
  );
}

function ReviewView({ items, counts, filter, search, selectedKeys, selectedCount, onFilter, onSearch, onSelectionChange, onOpen, onConfirm, onClearSelection, onContinue }: {
  items: ListingItem[];
  counts: { attention: number; warning: number; ready: number; total: number };
  filter: ReviewFilter; search: string; selectedKeys: Set<ItemKey>; selectedCount: number;
  onFilter: (filter: ReviewFilter) => void; onSearch: (value: string) => void;
  onSelectionChange: (keys: Set<ItemKey>) => void; onOpen: (item: ListingItem) => void;
  onConfirm: (type: "price" | "condition" | "both") => void; onClearSelection: () => void; onContinue: () => void;
}) {
  return (
    <section>
      <PageHeading eyebrow="步骤 3 / 5" title="先处理例外，再批量确认" description={`${counts.ready} 件已经就绪，${counts.attention} 件需要你的判断。价格和成色只有在你确认后才会用于导出。`} actions={<Button onPress={onContinue} isDisabled={!counts.ready}>生成平台文案<ArrowRight aria-hidden size={16} /></Button>} />
      <div className="metric-row">
        <MetricCard icon={Box} label="全部商品" value={counts.total} tone="neutral" />
        <MetricCard icon={AlertCircle} label="待处理" value={counts.attention} tone="warning" />
        <MetricCard icon={TriangleAlert} label="有警告" value={counts.warning} tone="danger" />
        <MetricCard icon={CheckCircle2} label="已确认" value={counts.ready} tone="success" />
      </div>

      <Card className="review-card">
        <Card.Header className="review-toolbar">
          <div className="review-toolbar__tabs">
            <Tabs selectedKey={filter} onSelectionChange={(key) => onFilter(key as ReviewFilter)}>
              <Tabs.ListContainer><Tabs.List aria-label="商品状态筛选">
                {([ ["attention", `待处理 ${counts.attention}`], ["warning", `警告 ${counts.warning}`], ["ready", `已就绪 ${counts.ready}`], ["all", `全部 ${counts.total}`] ] as Array<[ReviewFilter, string]>).map(([id, label]) => <Tabs.Tab id={id} key={id}>{label}<Tabs.Indicator /></Tabs.Tab>)}
              </Tabs.List></Tabs.ListContainer>
            </Tabs>
          </div>
          <div className="review-toolbar__tools">
            <div className="search-field">
              <Search className="search-field__icon" aria-hidden size={16} />
              <TextField className="search-field__control" value={search} onChange={onSearch} aria-label="搜索商品">
                <Input placeholder="搜索商品或文件夹" />
              </TextField>
            </div>
          </div>
        </Card.Header>

        {selectedCount > 0 ? (
          <div className="bulk-bar">
            <div><span className="bulk-bar__count">{selectedCount}</span><strong>件已选择</strong></div>
            <div className="bulk-bar__actions">
              <ReviewBulkConfirmDropdown onConfirm={onConfirm} />
              <Button size="sm" variant="secondary" onPress={() => onConfirm("condition")}><BadgeCheck aria-hidden size={15} />确认成色</Button>
              <Button size="sm" variant="ghost" onPress={onClearSelection}>清除选择</Button>
            </div>
          </div>
        ) : null}

        {items.length ? (
          <>
            <div className="desktop-table">
              <Table>
                <Table.ScrollContainer>
                  <Table.Content
                    aria-label="商品确认队列"
                    selectionMode="multiple"
                    selectedKeys={selectedKeys}
                    onSelectionChange={(keys) =>
                      onSelectionChange(
                        keys === "all"
                          ? new Set<ItemKey>(["all"])
                          : new Set<ItemKey>(
                              Array.from(keys, (key) =>
                                typeof key === "number" ? key : String(key),
                              ),
                            ),
                      )
                    }
                  >
                    <Table.Header>
                      <Table.Column isRowHeader>商品</Table.Column><Table.Column>待处理问题</Table.Column><Table.Column>价格</Table.Column><Table.Column>成色</Table.Column><Table.Column>市场依据</Table.Column><Table.Column>状态</Table.Column><Table.Column aria-label="操作"> </Table.Column>
                    </Table.Header>
                    <Table.Body>
                      {items.map((item, index) => <ReviewRow item={item} index={index} key={item.id} onOpen={onOpen} />)}
                    </Table.Body>
                  </Table.Content>
                </Table.ScrollContainer>
              </Table>
            </div>
            <div className="mobile-item-list">
              {items.map((item, index) => <MobileReviewCard item={item} index={index} key={item.id} isSelected={selectedKeys.has(item.id) || selectedKeys.has("all")} onSelect={(selected) => { const next = new Set(selectedKeys); if (selected) next.add(item.id); else { next.delete(item.id); next.delete("all"); } onSelectionChange(next); }} onOpen={onOpen} />)}
            </div>
            <Card.Footer className="table-footer"><span>显示 {items.length} 件 · 按异常优先排序</span><div><Button size="sm" variant="ghost" isDisabled><ArrowLeft size={14} />上一页</Button><Chip size="sm">1 / 1</Chip><Button size="sm" variant="ghost" isDisabled>下一页<ArrowRight size={14} /></Button></div></Card.Footer>
          </>
        ) : <EmptyState icon={Search} title="没有符合条件的商品" description="清除搜索或切换到“全部”查看其他商品。" />}
      </Card>
    </section>
  );
}

function MetricCard({ icon: Icon, label, value, tone }: { icon: typeof Box; label: string; value: number; tone: string }) {
  return <Card className={`metric-card metric-card--${tone}`}><Card.Content className="metric-card__content"><span><Icon aria-hidden size={18} /></span><div><strong><CountUp to={value} label={label} /></strong><small aria-hidden="true">{label}</small></div></Card.Content></Card>;
}

function ItemThumb({ item, index, large = false }: { item: ListingItem; index: number; large?: boolean }) {
  const palette = thumbPalettes[index % thumbPalettes.length];
  return <div className={`item-thumb ${large ? "item-thumb--large" : ""}`} style={{ background: `linear-gradient(145deg, ${palette[0]}, ${palette[1]})` }}><ImageIcon aria-hidden size={large ? 30 : 18} /><span>{item.imageNames.length}</span></div>;
}

function ReviewRow({ item, index, onOpen }: { item: ListingItem; index: number; onOpen: (item: ListingItem) => void }) {
  const issues = itemIssues(item);
  const ready = isBaseReady(item);
  return (
    <Table.Row id={item.id}>
      <Table.Cell><button className="item-identity" onClick={() => onOpen(item)}><ItemThumb item={item} index={index} /><span><strong>{item.title || "未识别商品"}</strong><small>{item.folderName}</small></span></button></Table.Cell>
      <Table.Cell><div className="issue-stack">{issues.slice(0, 2).map((issue) => <Chip key={issue} size="sm" color={item.analysisStatus === "failed" ? "danger" : "warning"}>{issue}</Chip>)}{issues.length > 2 ? <small>另有 {issues.length - 2} 项</small> : !item.warnings.length ? <span className="muted-ok"><Check size={14} />无阻断项</span> : null}</div></Table.Cell>
      <Table.Cell><div className="cell-stack"><strong>{item.price != null ? `$${item.price}` : "—"}</strong><small>{item.priceConfirmed ? "已确认" : item.priceSource === "user" ? "用户价格" : "AI 建议"}</small></div></Table.Cell>
      <Table.Cell><div className="cell-stack"><span>{item.condition ?? item.suggestedCondition ?? "—"}</span><small>{item.conditionConfirmed ? "已确认" : "待确认"}</small></div></Table.Cell>
      <Table.Cell><div className="market-cell"><div><Gauge aria-hidden size={14} /><strong>{item.research.usableCount} 条</strong></div><small>{confidenceLabel(item.research.confidence)}置信度 · {item.research.risk === "high" ? "难卖风险高" : "已分析"}</small></div></Table.Cell>
      <Table.Cell><Chip size="sm" color={ready ? "success" : item.analysisStatus === "failed" ? "danger" : "warning"}>{item.excluded ? "已排除" : ready ? "已确认" : item.analysisStatus === "failed" ? "分析失败" : "待处理"}</Chip></Table.Cell>
      <Table.Cell><Button isIconOnly size="sm" variant="ghost" aria-label={`检查 ${item.title}`} onPress={() => onOpen(item)}><ArrowRight aria-hidden size={16} /></Button></Table.Cell>
    </Table.Row>
  );
}

function MobileReviewCard({ item, index, isSelected, onSelect, onOpen }: { item: ListingItem; index: number; isSelected: boolean; onSelect: (selected: boolean) => void; onOpen: (item: ListingItem) => void }) {
  const issues = itemIssues(item);
  return <Card className="mobile-item-card"><Card.Header><Checkbox isSelected={isSelected} onChange={onSelect} aria-label={`选择 ${item.title}`}><Checkbox.Control><Checkbox.Indicator /></Checkbox.Control></Checkbox><ItemThumb item={item} index={index} /><div><Card.Title>{item.title}</Card.Title><Card.Description>{item.folderName}</Card.Description></div></Card.Header><Card.Content><div className="mobile-item-card__chips">{issues.slice(0, 2).map((issue) => <Chip key={issue} size="sm" color="warning">{issue}</Chip>)}</div><div className="mobile-item-card__facts"><span><small>价格</small><strong>{item.price != null ? `$${item.price}` : "待补充"}</strong></span><span><small>成色</small><strong>{item.condition ?? "待确认"}</strong></span></div></Card.Content><Card.Footer><span>{item.research.usableCount} 条市场样本</span><Button size="sm" variant="secondary" onPress={() => onOpen(item)}>检查<ArrowRight size={14} /></Button></Card.Footer></Card>;
}

function safeComparableUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function formatComparablePrice(comparable: MarketplaceComparable) {
  try {
    return new Intl.NumberFormat("en-CA", {
      style: "currency",
      currency: comparable.currency,
      maximumFractionDigits: 0,
    }).format(comparable.price);
  } catch {
    return `${comparable.currency} ${comparable.price}`;
  }
}

function formatObservedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "short", day: "numeric" }).format(date);
}

function ComparableEvidence({ comparables, usableCount }: { comparables: MarketplaceComparable[]; usableCount: number }) {
  if (!comparables.length) return null;
  const shown = comparables.slice(0, 5);
  const remaining = Math.max(0, comparables.length - shown.length, usableCount - shown.length);
  const sourceLabels: Record<MarketplaceComparable["source"], string> = {
    "facebook-direct": "Facebook 直接来源",
    "search-indexed": "搜索索引",
    manual: "用户补充",
  };
  return (
    <Card className="comparable-card">
      <Card.Header>
        <div><Card.Title>可比挂牌来源</Card.Title><Card.Description>用于支持价格区间，不代表实际成交价</Card.Description></div>
        <Chip size="sm">显示 {shown.length} 条</Chip>
      </Card.Header>
      <Card.Content>
        {shown.map((comparable) => {
          const safeUrl = safeComparableUrl(comparable.url);
          const content = (
            <>
              <div className="comparable-main"><strong>{comparable.title}</strong><span>{formatComparablePrice(comparable)}</span></div>
              <div className="comparable-meta"><span>{comparable.location || "地区未提供"}</span><span>{sourceLabels[comparable.source]}</span><span>{formatObservedAt(comparable.observedAt)}</span>{safeUrl ? <ExternalLink aria-hidden size={13} /> : null}</div>
            </>
          );
          return safeUrl ? (
            <a key={comparable.id} className="comparable-row" href={safeUrl} target="_blank" rel="noopener noreferrer" aria-label={`打开可比挂牌：${comparable.title}`}>{content}</a>
          ) : (
            <div key={comparable.id} className="comparable-row comparable-row--static">{content}</div>
          );
        })}
        {remaining > 0 ? <div className="comparable-more">另有 {remaining} 条可比挂牌计入汇总</div> : null}
      </Card.Content>
    </Card>
  );
}

function ItemDrawer({ state, item, currency, queue, onUpdate, onNext }: {
  state: ReturnType<typeof useOverlayState>; item: ListingItem | null; currency: string; queue: ListingItem[];
  onUpdate: (id: string, patch: Partial<ListingItem>) => void; onNext: () => void;
}) {
  if (!item) return null;
  return (
    <ItemDrawerForm
      key={item.id}
      state={state}
      item={item}
      currency={currency}
      queue={queue}
      onUpdate={onUpdate}
      onNext={onNext}
    />
  );
}

function ItemDrawerForm({ state, item, currency, queue, onUpdate, onNext }: {
  state: ReturnType<typeof useOverlayState>; item: ListingItem; currency: string; queue: ListingItem[];
  onUpdate: (id: string, patch: Partial<ListingItem>) => void; onNext: () => void;
}) {
  const [title, setTitle] = useState(item.title);
  const [description, setDescription] = useState(item.description);
  const [category, setCategory] = useState(item.category ?? "");
  const [price, setPrice] = useState(item.price?.toString() ?? item.suggestedPrice?.toString() ?? "");
  const [condition, setCondition] = useState<Condition | "">(item.condition ?? item.suggestedCondition ?? "");
  const [identityConfirmed, setIdentityConfirmed] = useState(item.identityConfirmed);
  const queueIndex = queue.findIndex((candidate) => candidate.id === item.id);
  function save(next = false) {
    onUpdate(item.id, {
      title: title.trim() || item.title,
      description: description.trim(),
      category: category.trim() || undefined,
      identityConfirmed,
      price: price ? Number(price) : undefined,
      priceConfirmed: Boolean(price),
      condition: condition || undefined,
      conditionConfirmed: Boolean(condition),
      warnings: item.warnings.filter((warning) => !warning.includes("价格明显")),
    });
    if (next) onNext();
  }

  return (
    <Drawer state={state}>
      <Drawer.Backdrop variant="blur">
        <Drawer.Content placement="right">
          <Drawer.Dialog className="item-drawer">
            <Drawer.CloseTrigger />
            <Drawer.Header><div><span className="eyebrow">{queueIndex >= 0 ? `待处理队列 ${queueIndex + 1} / ${queue.length}` : "商品详情"}</span><Drawer.Heading>{item.title}</Drawer.Heading><p>{item.folderName} · {item.imageNames.length} 张照片</p></div></Drawer.Header>
            <Drawer.Body>
              <div className="drawer-gallery"><ItemThumb item={item} index={Math.max(queueIndex, 0)} large /><div>{item.imageNames.slice(0, 3).map((name) => <span key={name}><FileImage size={15} />{name}</span>)}</div></div>
              {item.analysisStatus === "failed" ? <Alert status="danger"><Alert.Indicator /><Alert.Content><Alert.Title>AI 分析需要处理</Alert.Title><Alert.Description>{item.analysisError}</Alert.Description></Alert.Content></Alert> : null}
              <section className="drawer-section"><div className="section-title"><div><span>1</span><div><h3>商品身份</h3><p>置信度：{confidenceLabel(item.identityConfidence)}</p></div></div><Chip size="sm" color={identityConfirmed ? "success" : "warning"}>{identityConfirmed ? "已确认" : "待确认"}</Chip></div><TextField value={title} onChange={setTitle}><Label>商品标题</Label><Input placeholder="输入准确的商品名称与型号" /></TextField><TextField value={description} onChange={setDescription}><Label>商品描述</Label><TextArea rows={3} placeholder="补充功能、配件与已知瑕疵" /></TextField><TextField value={category} onChange={setCategory}><Label>平台类目（可选）</Label><Input placeholder="AI 无法确定时可以留空" /></TextField><Checkbox isSelected={identityConfirmed} onChange={setIdentityConfirmed}><Checkbox.Control><Checkbox.Indicator /></Checkbox.Control><Checkbox.Content><span>商品身份与信息正确</span><small>人工修改会覆盖当前 AI 建议，并在保存后将旧文案标记为需更新。</small></Checkbox.Content></Checkbox></section>
              <Separator />
              <section className="drawer-section"><div className="section-title"><div><span>2</span><div><h3>价格与市场依据</h3><p>{item.research.usableCount} 条 Facebook 可比挂牌</p></div></div><Chip size="sm" color={item.research.confidence === "low" ? "warning" : "success"}>{confidenceLabel(item.research.confidence)}置信度</Chip></div><div className="price-evidence"><div><small>AI 建议挂牌价</small><strong>{item.research.suggestedListPrice != null ? `$${item.research.suggestedListPrice}` : "暂无"}</strong></div><div><small>建议范围</small><strong>{item.research.p25 != null && item.research.p75 != null ? `$${item.research.p25}–$${item.research.p75}` : "样本不足"}</strong></div><div><small>快速出售参考</small><strong>{item.research.quickSalePrice != null ? `$${item.research.quickSalePrice}` : "暂无"}</strong></div></div>{item.research.rationale ? <p className="evidence-note"><Info size={15} />{item.research.rationale}</p> : null}{item.research.status === "insufficient" || item.research.status === "failed" ? <Alert status="warning"><Alert.Indicator /><Alert.Content><Alert.Title>市场依据有限</Alert.Title><Alert.Description>{item.research.limitations[0] || "你仍然可以手动确认价格。"}</Alert.Description></Alert.Content></Alert> : null}<ComparableEvidence comparables={item.research.comparables} usableCount={item.research.usableCount} /><TextField value={price} onChange={setPrice}><Label>最终价格（{currency}）</Label><Input inputMode="numeric" placeholder="例如 85" /></TextField><div className="inline-actions">{item.suggestedPrice != null ? <Button size="sm" variant="secondary" onPress={() => setPrice(String(item.suggestedPrice))}>采用建议 ${item.suggestedPrice}</Button> : null}{item.priceSource === "user" && item.price != null ? <Chip size="sm">用户原价 ${item.price}</Chip> : null}</div></section>
              <Separator />
              <section className="drawer-section"><div className="section-title"><div><span>3</span><div><h3>成色</h3><p>最终值会用于 Facebook 模板</p></div></div></div><Alert status="accent"><Alert.Indicator /><Alert.Content><Alert.Description>AI 只能判断照片中可见的外观，无法确认功能、内部损坏或配件完整性。</Alert.Description></Alert.Content></Alert><div className="condition-grid">{CONDITIONS.map((value) => <Button key={value} size="sm" variant={condition === value ? "primary" : "secondary"} onPress={() => setCondition(value)}>{condition === value ? <Check size={14} /> : null}{value}</Button>)}</div></section>
              {item.note ? <section className="drawer-section note-panel"><span className="eyebrow">item.md</span><p>{item.note}</p></section> : null}
            </Drawer.Body>
            <Drawer.Footer><Button variant="ghost" slot="close">暂不处理</Button><Button variant="secondary" onPress={() => save(false)}>保存</Button><Button onPress={() => save(true)}>保存并查看下一项<ArrowRight size={15} /></Button></Drawer.Footer>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    </Drawer>
  );
}

function CopyView({ items, item, platform, platforms, city, wechatScene, working, onPlatform, onItem, onWechatScene, onRegenerate, onActivateVersion, onContinue }: {
  items: ListingItem[]; item?: ListingItem; platform: Platform; platforms: Platform[]; city: string; wechatScene: WechatScene; working: string | null;
  onPlatform: (platform: Platform) => void; onItem: (id: string) => void; onWechatScene: (scene: WechatScene) => void;
  onRegenerate: (item: ListingItem, platform: Platform) => void;
  onActivateVersion: (itemId: string, platform: Platform, versionId: string) => void;
  onContinue: () => void;
}) {
  const readyItems = items.filter((candidate) => isBaseReady(candidate) && !candidate.excluded);
  if (!item || !readyItems.length) return <section><PageHeading eyebrow="步骤 4 / 5" title="生成平台文案" description="先确认商品身份、价格和成色，再生成平台优化文案。" /><EmptyState icon={WandSparkles} title="还没有可生成的商品" description="返回确认页处理阻断项，或排除暂时不出售的商品。" /></section>;
  const state = item.copy[platform];
  const version = [...state.versions].reverse().find((candidate) => candidate.current) ?? state.versions.at(-1);
  return (
    <section>
      <PageHeading eyebrow="步骤 4 / 5" title="为每个平台写最合适的版本" description="文案会根据平台语言、受众和格式分别优化，不做机械翻译。" actions={<Button onPress={onContinue}>检查导出包<ArrowRight size={16} /></Button>} />
      <div className="copy-workspace">
        <Card className="copy-items"><Card.Header><div><Card.Title>已确认商品</Card.Title><Card.Description>{readyItems.length} 件可生成</Card.Description></div></Card.Header><Card.Content>{readyItems.map((candidate, index) => <button key={candidate.id} className={`copy-item ${candidate.id === item.id ? "is-active" : ""}`} onClick={() => onItem(candidate.id)}><ItemThumb item={candidate} index={index} /><span><strong>{candidate.title}</strong><small>{platforms.filter((entry) => candidate.copy[entry].status === "ready").length}/{platforms.length} 个平台完成</small></span><ArrowRight size={15} /></button>)}</Card.Content></Card>
        <Card className="copy-preview"><Card.Header className="copy-preview__header"><Tabs selectedKey={platform} onSelectionChange={(key) => onPlatform(key as Platform)}><Tabs.ListContainer><Tabs.List aria-label="文案平台">{platforms.map((id) => { const Icon = PLATFORM_ICONS[id]; return <Tabs.Tab id={id} key={id}><Icon aria-hidden size={15} />{PLATFORM_LABELS[id]}<span className={`platform-dot platform-dot--${item.copy[id].status}`} /><Tabs.Indicator /></Tabs.Tab>; })}</Tabs.List></Tabs.ListContainer></Tabs><div className="copy-preview__controls">{platform === "wechat" ? <Select className="scene-select" selectedKey={wechatScene} onSelectionChange={(key) => onWechatScene(key as WechatScene)} aria-label="微信发布场景"><Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger><Select.Popover><ListBox><ListBox.Item id="group" textValue="本地二手微信群">本地二手微信群<ListBox.ItemIndicator /></ListBox.Item><ListBox.Item id="moments" textValue="朋友圈">朋友圈<ListBox.ItemIndicator /></ListBox.Item></ListBox></Select.Popover></Select> : <Chip size="sm">AI 自动选择语言</Chip>}<Button size="sm" variant="secondary" isPending={working === `copy-${item.id}-${platform}`} onPress={() => onRegenerate(item, platform)}><RefreshCw aria-hidden size={14} />再生成一个版本</Button></div></Card.Header><Card.Content>
          {state.status === "failed" ? <Alert status="danger"><Alert.Indicator /><Alert.Content><Alert.Title>{PLATFORM_LABELS[platform]} 文案生成失败</Alert.Title><Alert.Description>{state.error || "之前的成功版本没有被覆盖。"}</Alert.Description></Alert.Content></Alert> : null}
          {state.status === "stale" ? <Alert status="warning"><Alert.Indicator /><Alert.Content><Alert.Title>商品信息已更新</Alert.Title><Alert.Description>当前文案可能不再准确。重新生成前，旧版本会继续保留。</Alert.Description></Alert.Content></Alert> : null}
          {state.status === "generating" ? <div className="copy-skeleton"><Skeleton className="skeleton-title" /><Skeleton className="skeleton-line" /><Skeleton className="skeleton-line" /><Skeleton className="skeleton-line short" /></div> : version ? <CopyVersionPanel key={`${item.id}-${platform}-${state.versions.length}`} versions={state.versions} onActivate={(versionId) => onActivateVersion(item.id, platform, versionId)} /> : <EmptyState icon={Sparkles} title={`还没有 ${PLATFORM_LABELS[platform]} 文案`} description="确认当前发布场景后，让 AI 生成针对该平台优化的一个最佳版本。" action={<Button onPress={() => onRegenerate(item, platform)}><Sparkles size={16} />生成文案</Button>} />}
        </Card.Content><Card.Footer className="copy-footer"><div><strong>${item.price}</strong><span>{item.condition} · {city}</span></div></Card.Footer></Card>
      </div>
    </section>
  );
}

function CopyVersionPanel({ versions, onActivate }: { versions: CopyVersion[]; onActivate: (versionId: string) => void }) {
  const current = versions.find((version) => version.current) ?? versions.at(-1)!;
  const [selectedId, setSelectedId] = useState(current.id);
  const selected = versions.find((version) => version.id === selectedId) ?? current;
  const displayIndex = versions.findIndex((version) => version.id === selected.id) + 1;
  const fullCopy = `${selected.title}\n\n${selected.body}${selected.hashtags?.length ? `\n\n${selected.hashtags.map((tag) => `#${tag}`).join(" ")}` : ""}`;
  return (
    <div className="copy-document">
      <div className="copy-document__meta">
        <div>
          <Chip size="sm" color={selected.current ? "success" : "default"}>{selected.current ? "当前采用" : "历史版本"}</Chip>
          <Select className="version-select" selectedKey={selectedId} onSelectionChange={(key) => setSelectedId(String(key))} aria-label="查看文案版本">
            <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
            <Select.Popover><ListBox>{versions.map((version, index) => <ListBox.Item key={version.id} id={version.id} textValue={`版本 ${index + 1}`}>版本 {index + 1}{version.current ? " · 当前" : ""}<ListBox.ItemIndicator /></ListBox.Item>)}</ListBox></Select.Popover>
          </Select>
          <span>版本 {displayIndex} · {selected.language}</span>
        </div>
        <div className="copy-version-actions">{!selected.current ? <Button size="sm" variant="secondary" onPress={() => onActivate(selected.id)}><Check size={14} />采用此版本</Button> : null}<CopyButton value={fullCopy} label="复制全文" /></div>
      </div>
      <div className="copy-field"><small>标题</small><div><h2>{selected.title}</h2><CopyButton value={selected.title} /></div></div>
      <div className="copy-field"><small>正文</small><p>{selected.body}</p></div>
      {selected.category ? <div className="copy-field compact"><small>类目</small><Chip>{selected.category}</Chip></div> : null}
      {selected.hashtags?.length ? <div className="copy-field compact"><small>Hashtags</small><div className="hashtag-row">{selected.hashtags.map((tag) => <Chip key={tag} size="sm">#{tag}</Chip>)}</div></div> : null}
    </div>
  );
}

function ExportView({ items, platforms, working, onExport, onReview }: { items: ListingItem[]; platforms: Platform[]; working: string | null; onExport: () => void; onReview: () => void }) {
  const included = items.filter((item) => !item.excluded);
  const blocked = included.filter((item) => !isBaseReady(item));
  const exportable = included.filter(isBaseReady);
  const missingCopyCount = exportable.filter((item) =>
    platforms.some((platform) => item.copy[platform].versions.length === 0),
  ).length;
  return (
    <section>
      <PageHeading eyebrow="步骤 5 / 5" title="下载整理好的上传包" description="我们不会替你发布。ZIP 中包含平台文件、图片映射和每个平台的上传说明。" />
      {blocked.length ? <Alert className="export-warning" status="warning"><Alert.Indicator /><Alert.Content><Alert.Title>还有 {blocked.length} 件商品未完成确认</Alert.Title><Alert.Description>先修复价格、成色或身份问题，或将这些商品排除出本次导出。</Alert.Description></Alert.Content><Button size="sm" variant="secondary" onPress={onReview}>查看问题</Button></Alert> : null}
      {missingCopyCount ? <Alert className="export-warning" status="warning"><Alert.Indicator /><Alert.Content><Alert.Title>还有 {missingCopyCount} 件商品缺少所选平台文案</Alert.Title><Alert.Description>请先回到文案页生成缺失版本；旧版本或已标记过期的版本仍会保留供你判断。</Alert.Description></Alert.Content></Alert> : null}
      <div className="export-grid">
        <Card className="package-card"><Card.Header><span className="package-illustration"><FileArchive aria-hidden size={32} /></span><div><Card.Title>DraftCrate 上传包</Card.Title><Card.Description>{exportable.length} 件商品 · {platforms.length} 个平台 · ZIP</Card.Description></div></Card.Header><Card.Content><div className="package-tree">{platforms.map((platform) => <div key={platform}><FolderOpen size={15} /> {platform}/ <span>{PLATFORM_EXPORT_DETAILS[platform]}</span></div>)}<div><FileSpreadsheet size={15} /> manifest.csv <span>{exportable.reduce((total, item) => total + item.imageNames.length, 0)} 张图片的映射</span></div><div><FileSpreadsheet size={15} /> UPLOAD_GUIDE.md</div></div></Card.Content><Card.Footer><Button size="lg" onPress={onExport} isPending={working === "export"} isDisabled={!exportable.length || blocked.length > 0 || missingCopyCount > 0}><Download aria-hidden size={18} />生成并下载 ZIP</Button><span>{blocked.length ? "请先处理或排除全部阻断商品" : missingCopyCount ? "请先生成全部所选平台文案" : "包含图片文件名映射，不复制原始照片"}</span></Card.Footer></Card>
        <div className="export-platforms">{platforms.map((platform) => { const Icon = PLATFORM_ICONS[platform]; const available = exportable.filter((item) => item.copy[platform].versions.length > 0).length; return <Card key={platform}><Card.Content><span className="platform-export-icon"><Icon aria-hidden size={19} /></span><div><strong>{PLATFORM_LABELS[platform]}</strong><small>{available}/{exportable.length} 有可用文案</small></div>{available === exportable.length && available > 0 ? <CheckCircle2 className="success-icon" size={18} /> : <Chip size="sm" color="warning">需要生成</Chip>}</Card.Content></Card>; })}<Card className="upload-note"><Card.Content><Info aria-hidden size={18} /><p><strong>导出不等于发布。</strong> 下载后请按 ZIP 根目录中的 <code>UPLOAD_GUIDE.md</code> 前往对应入口完成上传。</p></Card.Content></Card></div>
      </div>
    </section>
  );
}
