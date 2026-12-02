import type { BoxStatus, MovementType } from "@prisma/client";
import { Badge } from "@/components/ui/badge";

export function BoxStatusBadge({ status }: { status: BoxStatus }) {
  switch (status) {
    case "AVAILABLE":
      return <Badge variant="success">Available</Badge>;
    case "CREATED":
      return <Badge variant="info">Created (Pending In)</Badge>;
    case "DISPATCHED":
      return <Badge variant="destructive">Dispatched</Badge>;
    case "DAMAGED":
      return <Badge variant="destructive">Damaged</Badge>;
    case "INACTIVE":
      return <Badge variant="muted">Inactive</Badge>;
  }
}

export function MovementTypeBadge({ type }: { type: MovementType }) {
  switch (type) {
    case "STOCK_IN":
      return <Badge variant="success">Stock In</Badge>;
    case "STOCK_OUT":
      return <Badge variant="destructive">Stock Out</Badge>;
    case "DAMAGE":
      return <Badge variant="destructive">Damage</Badge>;
    case "ADJUSTMENT":
      return <Badge variant="warning">Adjustment</Badge>;
    case "LOCATION_TRANSFER":
      return <Badge variant="info">Transfer</Badge>;
    case "REVERSAL":
      return <Badge variant="warning">Reversal</Badge>;
  }
}
