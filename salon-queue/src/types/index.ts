export type Salon = {
  id: string;
  name: string;
  created_at: string;
};

export type Customer = {
  id: string;
  name: string;
  phone: string;
  created_at: string;
};

export type QueueStatus =
  | "waiting"
  | "in_progress"
  | "completed"
  | "cancelled";

export type QueueEntry = {
  id: string;
  salon_id: string;
  customer_id: string;
  service: string;
  status: QueueStatus;
  position: number;
  joined_at: string;
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
};

export type QueueEntryWithCustomer = QueueEntry & {
  customers: {
    name: string;
    phone: string;
  };
};

export type NewCustomerInput = {
  name: string;
  phone: string;
};

export type NewQueueEntryInput = {
  service: string;
};

export type AddToQueueResult = {
  success: boolean;
  error?: string;
};