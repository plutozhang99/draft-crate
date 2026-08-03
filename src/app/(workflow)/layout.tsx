import { WorkflowProvider } from "@/components/draftcrate-dashboard";

export default function WorkflowLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <WorkflowProvider>{children}</WorkflowProvider>;
}
