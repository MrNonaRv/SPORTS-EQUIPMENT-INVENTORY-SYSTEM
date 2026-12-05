export type Role = 'admin' | 'student' | 'faculty';
export type UserStatus = 'pending' | 'approved' | 'rejected';

export interface User {
  id: string; // ID Number
  name: string;
  role: Role;
  department?: string;
  contact?: string;
  status: UserStatus;
  password?: string;
}

export interface Equipment {
  id: string;
  equipmentCode?: string; // Primary Equipment ID / Code (e.g. EQ-0001, BB-001, ARN-003)
  equipmentCodes?: string[]; // Individual unit Equipment IDs / Codes assigned to units
  name: string;
  description?: string;
  category: string;
  total: number; // Active Total Units (with damaged units subtracted)
  registeredTotal?: number; // Base / Registered Total Quantity before damage deduction
  available: number;
  borrowed: number;
  inRepair: number;
  damaged: number;
  location?: string;
  lastChecked?: string;
}

export type EquipmentConditionAction =
  | 'mark_damaged'
  | 'mark_repair'
  | 'move_damaged_to_repair'
  | 'restore_from_repair'
  | 'restore_from_damaged';

export type RequestStatus = 'pending' | 'approved' | 'declined' | 'returned' | 'return_pending' | 'overdue' | 'cancelled' | 'expired';

export interface BorrowRequestItem {
  equipmentId: string;
  quantity: number;
}

export interface BorrowRequest {
  id: string;
  userId: string;
  // Legacy support
  equipmentId?: string;
  quantity?: number;
  // New array format
  items?: BorrowRequestItem[];
  purpose: string;
  pickupDate: string;
  returnDate: string;
  status: RequestStatus;
  requestDate: string;
  returnCondition?: 'Good' | 'Damaged';
}

export interface ArrivalRecord {
  id: string;
  equipmentCode?: string;
  equipmentCodes?: string[];
  arrivalType?: 'new' | 'restock';
  equipmentName: string;
  category: string;
  quantity: number;
  condition: string;
  supplier?: string;
  location: string;
  description?: string;
  notes?: string;
  date: string;
  receivedBy?: string;
}

export interface AppState {
  users: User[];
  equipment: Equipment[];
  requests: BorrowRequest[];
  arrivalRecords?: ArrivalRecord[];
  currentUser: User | null;
  currentView: 'landing' | 'login_admin' | 'login_borrower' | 'signup' | 'public_dashboard' | 'borrower_dashboard' | 'admin_dashboard';
  theme: 'dark' | 'light';
}

/**
 * Dynamic Total Units Calculation:
 * When there is damage, it is subtracted from the registered total units.
 * Total Units = Registered Total - Damaged Quantity
 */
export const computeTotalUnits = (
  registeredTotal: number,
  damaged: number = 0
): number => {
  const safeRegistered = Math.max(0, Math.floor(registeredTotal || 0));
  const safeDamaged = Math.max(0, Math.floor(damaged || 0));
  return Math.max(0, safeRegistered - safeDamaged);
};

/**
 * Dynamic Available Units Calculation Formula:
 * Available Units = Total Units - (Under Repair Quantity + Borrowed Quantity)
 * If registered total and damaged are provided, Total Units = Registered Total - Damaged Quantity.
 */
export const computeAvailableUnits = (
  totalUnitsOrRegistered: number,
  damagedOrInRepair: number = 0,
  inRepairOrBorrowed: number = 0,
  borrowed: number = 0
): number => {
  const safeTotal = Math.max(0, Math.floor(totalUnitsOrRegistered || 0));
  const safeDamaged = Math.max(0, Math.floor(damagedOrInRepair || 0));
  const safeInRepair = Math.max(0, Math.floor(inRepairOrBorrowed || 0));
  const safeBorrowed = Math.max(0, Math.floor(borrowed || 0));

  // If damaged is supplied:
  const totalUnits = Math.max(0, safeTotal - safeDamaged);
  return Math.max(0, totalUnits - safeBorrowed - safeInRepair);
};

export const getEquipmentTotal = (eq: Equipment): number => {
  if (eq.registeredTotal !== undefined) {
    return computeTotalUnits(eq.registeredTotal, eq.damaged);
  }
  return eq.total;
};

export const getEquipmentAvailable = (eq: Equipment): number => {
  const totalUnits = getEquipmentTotal(eq);
  return Math.max(0, totalUnits - (eq.borrowed || 0) - (eq.inRepair || 0));
};
