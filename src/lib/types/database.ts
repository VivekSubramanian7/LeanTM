export type Role = "founder" | "admin" | "member";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  created_at: string;
}

export interface Profile {
  id: string;
  org_id: string;
  role: Role;
  full_name: string;
  email: string;
  admin_id: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Team {
  id: string;
  org_id: string;
  name: string;
  created_at: string;
}

export interface TaskState {
  id: string;
  org_id: string;
  name: string;
  position: number;
  color: string;
  is_terminal: boolean;
}

export interface Client {
  id: string;
  org_id: string;
  name: string;
  contact_email: string | null;
  created_at: string;
}

export interface Workflow {
  id: string;
  org_id: string;
  name: string;
  created_by: string | null;
  created_at: string;
}

export interface WorkflowStep {
  id: string;
  workflow_id: string;
  position: number;
  title: string;
  assignee_team_id: string | null;
  due_date_offset_days: number;
  created_at: string;
}

export type WorkflowGate = "pending" | "active" | "done";

export interface Task {
  id: string;
  org_id: string;
  title: string;
  description: string | null;
  created_by: string | null;
  assignee_id: string | null;
  client_id: string | null;
  state_id: string;
  due_date: string; // yyyy-MM-dd
  workflow_id: string | null;
  parent_task_id: string | null;
  workflow_step_position: number | null;
  workflow_gate: WorkflowGate | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Invitation {
  id: string;
  org_id: string;
  email: string;
  role: "admin" | "member";
  invited_by: string | null;
  admin_id: string | null;
  token: string;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}
