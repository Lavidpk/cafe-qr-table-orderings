"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Order = {
  id: string;
  order_number: number;
  status: string;
  customer_name: string | null;
  table_id: string | null;
  created_at: string;
  subtotal: number | null;
  tax: number | null;
  discount: number | null;
  total: number | null;
};

type OrderItem = {
  id: string;
  order_id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
};

type RestaurantTable = {
  id: string;
  table_number: number;
  qr_token: string;
};

const statusSteps = [
  {
    key: "new",
    title: "Order Received",
    description: "Your order has been received.",
  },
  {
    key: "accepted",
    title: "Order Accepted",
    description: "The cafe has accepted your order.",
  },
  {
    key: "preparing",
    title: "Preparing",
    description: "Your order is being prepared.",
  },
  {
    key: "ready",
    title: "Ready",
    description: "Your order is ready.",
  },
  {
    key: "served",
    title: "Served",
    description: "Your order has been served.",
  },
  {
    key: "completed",
    title: "Completed",
    description: "Enjoy your order!",
  },
];

function getStepIndex(status: string) {
  switch (status) {
    case "new":
      return 0;

    case "accepted":
      return 1;

    case "preparing":
      return 2;

    case "ready":
      return 3;

    case "served":
      return 4;

    case "completed":
      return 5;

    default:
      return 0;
  }
}

function formatDateTime(dateString: string) {
  try {
    return new Date(dateString).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function OrderStatusPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const [orderNumber, setOrderNumber] = useState("");
  const [orderAccessToken, setOrderAccessToken] = useState("");
  const [order, setOrder] = useState<Order | null>(null);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [table, setTable] = useState<RestaurantTable | null>(null);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  /*
   * LOAD ORDER
   *
   * The URL value is the private customer_access_token.
   *
   * Example:
   * /order-status/e2df7a70-f3ea-4f80-9303-013fa39fe5d3
   *
   * The customer still sees the normal order number
   * on the page.
   */
  async function loadOrder(accessToken: string) {
    try {
      if (!accessToken) {
        setOrder(null);
        setOrderItems([]);
        setTable(null);
        setNotFound(true);
        setLoading(false);
        return;
      }

      const { data, error } = await supabase.rpc(
        "get_customer_order_status",
        {
          p_access_token: accessToken,
        }
      );

      if (error) {
        console.error("Error loading order:", error);
        setLoading(false);
        return;
      }

      if (!data || !data.order) {
        setOrder(null);
        setOrderItems([]);
        setTable(null);
        setNotFound(true);
        setLoading(false);
        return;
      }

      const orderData = data.order as Order;
      const itemsData = Array.isArray(data.order_items)
        ? (data.order_items as OrderItem[])
        : [];
      const tableData = data.table as RestaurantTable | null;

      setOrder(orderData);
      setOrderItems(itemsData);
      setTable(tableData);

      /*
       * Display normal order number to the customer.
       * Never display the private access token.
       */
      setOrderNumber(String(orderData.order_number));
      setNotFound(false);
      setLoading(false);
    } catch (error) {
      console.error("Unexpected order loading error:", error);
      setLoading(false);
    }
  }

  /*
   * LIVE CUSTOMER STATUS TRACKING
   *
   * Customer order data is now loaded only through the secure
   * get_customer_order_status RPC. We intentionally do not subscribe
   * directly to public.orders here because a direct Realtime payload
   * can expose database rows before the client-side token check runs.
   *
   * The secure RPC is polled every 5 seconds so the customer still
   * receives live status updates without exposing other orders.
   */
  useEffect(() => {
    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | null = null;

    async function startTracking() {
      try {
        const resolvedParams = await params;

        if (cancelled) {
          return;
        }

        /*
         * This is the PRIVATE CUSTOMER ACCESS TOKEN.
         */
        const accessToken = resolvedParams.orderNumber;
        setOrderAccessToken(accessToken);

        if (!accessToken) {
          setNotFound(true);
          setLoading(false);
          return;
        }

        /* Initial secure load. */
        await loadOrder(accessToken);

        if (cancelled) {
          return;
        }

        /*
         * Refresh through the secure RPC only.
         * This keeps the existing live-update experience while
         * preventing direct customer reads of public tables.
         */
        interval = setInterval(() => {
          if (!cancelled) {
            loadOrder(accessToken);
          }
        }, 5000);
      } catch (error) {
        if (!cancelled) {
          console.error("Customer tracking error:", error);
          setLoading(false);
        }
      }
    }

    startTracking();

    return () => {
      cancelled = true;

      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };
  }, []);

  /*
   * ORDER DETAILS
   */
  function OrderDetails() {
    return (
      <div style={styles.orderDetails}>
        <div style={styles.sectionTitle}>
          YOUR ORDER
        </div>

        {orderItems.length > 0 ? (
          <>
            <div style={styles.itemsList}>
              {orderItems.map((item) => (
                <div
                  key={item.id}
                  style={styles.itemRow}
                >
                  <div style={styles.itemMain}>
                    <div style={styles.itemName}>
                      {item.item_name}
                    </div>

                    <div style={styles.itemMeta}>
                      Quantity: {item.quantity}
                    </div>
                  </div>

                  <div style={styles.itemPrice}>
                    ₹{Number(item.total_price ?? 0).toFixed(2)}
                  </div>
                </div>
              ))}
            </div>

            <div style={styles.orderTotalRow}>
              <span style={styles.orderTotalLabel}>
                TOTAL
              </span>

              <span style={styles.orderTotalValue}>
                ₹{Number(order?.total ?? 0).toFixed(2)}
              </span>
            </div>
          </>
        ) : (
          <div style={styles.noItems}>
            No items found for this order.
          </div>
        )}
      </div>
    );
  }

  /*
   * BACK TO MENU
   *
   * IMPORTANT:
   *
   * ?token=${orderAccessToken}
   *
   * tells the existing MenuClient to load the existing
   * customer order session and restore the customer's
   * saved name/mobile details.
   */
  function BackToMenuButton() {
    if (!table?.qr_token || !order) {
      return null;
    }

    return (
      <button
        type="button"
        onClick={() => {
          window.location.href =
            `/order/${table.qr_token}?token=${encodeURIComponent(orderAccessToken)}`;
        }}
        style={styles.backToMenuButton}
      >
        ← Back to Menu
      </button>
    );
  }

  /*
   * LOADING
   */
  if (loading) {
    return (
      <main style={styles.page}>
        <div style={styles.container}>
          <div style={styles.card}>
            <div style={styles.header}>
              <h1 style={styles.brand}>
                The Bawre House
              </h1>

              <div style={styles.subtitle}>
                ORDER STATUS
              </div>
            </div>

            <div style={styles.loadingContainer}>
              <div style={styles.loadingSpinner} />

              <p style={styles.loadingText}>
                Loading your order...
              </p>
            </div>
          </div>
        </div>
      </main>
    );
  }

  /*
   * ORDER NOT FOUND
   */
  if (notFound || !order) {
    return (
      <main style={styles.page}>
        <div style={styles.container}>
          <div style={styles.card}>
            <div style={styles.header}>
              <h1 style={styles.brand}>
                The Bawre House
              </h1>

              <div style={styles.subtitle}>
                ORDER STATUS
              </div>
            </div>

            <div style={styles.errorIcon}>
              !
            </div>

            <h2 style={styles.errorTitle}>
              Order Not Found
            </h2>

            <p style={styles.message}>
              We couldn't find your order.
            </p>

            <p style={styles.smallMessage}>
              Please reopen the tracking link from
              your order confirmation or contact
              The Bawre House team.
            </p>
          </div>
        </div>
      </main>
    );
  }

  /*
   * CANCELLED
   */
  if (order.status === "cancelled") {
    return (
      <main style={styles.page}>
        <div style={styles.container}>
          <div style={styles.card}>
            <div style={styles.header}>
              <h1 style={styles.brand}>
                The Bawre House
              </h1>

              <div style={styles.subtitle}>
                ORDER STATUS
              </div>
            </div>

            <div style={styles.cancelIcon}>
              ×
            </div>

            <h2 style={styles.errorTitle}>
              Order Cancelled
            </h2>

            <p style={styles.message}>
              Order #{order.order_number} has been
              cancelled.
            </p>

            <p style={styles.smallMessage}>
              Please contact The Bawre House team if
              you need assistance.
            </p>

            <div style={styles.cancelInfo}>
              Order placed on{" "}
              {formatDateTime(order.created_at)}
            </div>

            <BackToMenuButton />
          </div>
        </div>
      </main>
    );
  }

  const currentStep = getStepIndex(
    order.status
  );

  const currentStatus =
    statusSteps[currentStep] ??
    statusSteps[0];

  return (
    <main style={styles.page}>
      <div style={styles.container}>
        <div style={styles.card}>

          {/* HEADER */}
          <div style={styles.header}>
            <h1 style={styles.brand}>
              The Bawre House
            </h1>

            <div style={styles.subtitle}>
              ORDER STATUS
            </div>
          </div>

          {/* ORDER / TABLE INFORMATION */}
          <div style={styles.orderInfo}>
            <div>
              <div style={styles.label}>
                ORDER
              </div>

              <div style={styles.orderNumber}>
                #{order.order_number}
              </div>
            </div>

            {table && (
              <div style={styles.tableInfo}>
                <div style={styles.label}>
                  TABLE
                </div>

                <div style={styles.tableNumber}>
                  {table.table_number}
                </div>
              </div>
            )}
          </div>

          <div style={styles.divider} />

          {/* CUSTOMER */}
          {order.customer_name && (
            <div style={styles.customer}>
              Hello{" "}
              <strong>
                {order.customer_name}
              </strong>
            </div>
          )}

          {/* ORDER DETAILS */}
          <OrderDetails />

          {/* CURRENT STATUS */}
          <div style={styles.statusBox}>
            <div style={styles.statusIcon}>
              {currentStep === 5
                ? "✓"
                : "●"}
            </div>

            <div style={styles.statusTitle}>
              {currentStatus.title}
            </div>

            <div style={styles.statusDescription}>
              {currentStatus.description}
            </div>
          </div>

          {/* TIMELINE */}
          <div style={styles.timeline}>
            {statusSteps.map(
              (step, index) => {
                const completed =
                  index < currentStep;

                const current =
                  index === currentStep;

                const upcoming =
                  index > currentStep;

                return (
                  <div
                    key={step.key}
                    style={styles.timelineRow}
                  >
                    <div
                      style={styles.timelineLeft}
                    >
                      <div
                        style={{
                          ...styles.circle,

                          ...(completed ||
                          current
                            ? styles.circleActive
                            : {}),

                          ...(current
                            ? styles.circleCurrent
                            : {}),
                        }}
                      >
                        {completed
                          ? "✓"
                          : current
                          ? "●"
                          : ""}
                      </div>

                      {index <
                        statusSteps.length -
                          1 && (
                        <div
                          style={{
                            ...styles.line,

                            ...(completed
                              ? styles.lineActive
                              : {}),
                          }}
                        />
                      )}
                    </div>

                    <div
                      style={{
                        ...styles.stepContent,
                        opacity: upcoming
                          ? 0.55
                          : 1,
                      }}
                    >
                      <div
                        style={{
                          ...styles.stepTitle,

                          ...(completed ||
                          current
                            ? styles.stepTitleActive
                            : {}),
                        }}
                      >
                        {step.title}
                      </div>

                      <div
                        style={
                          styles.stepDescription
                        }
                      >
                        {step.description}
                      </div>
                    </div>
                  </div>
                );
              }
            )}
          </div>

          {/* ORDER DATE */}
          <div style={styles.orderDate}>
            Order placed{" "}
            {formatDateTime(
              order.created_at
            )}
          </div>

          {/* LIVE UPDATES */}
          <div style={styles.footer}>
            <div style={styles.liveDot} />

            <span>
              Live order updates
            </span>
          </div>

          {/* BACK TO MENU */}
          <BackToMenuButton />
        </div>
      </div>
    </main>
  );
}

const styles: Record<
  string,
  React.CSSProperties
> = {
  page: {
    minHeight: "100vh",
    background: "#f5f5f5",
    padding: "20px",
    fontFamily:
      "Arial, Helvetica, sans-serif",
    color: "#111827",
  },

  container: {
    width: "100%",
    maxWidth: "520px",
    margin: "0 auto",
  },

  card: {
    background: "#ffffff",
    borderRadius: "20px",
    padding: "24px",
    boxShadow:
      "0 10px 30px rgba(0,0,0,0.08)",
  },

  header: {
    textAlign: "center",
    marginBottom: "24px",
  },

  brand: {
    margin: 0,
    fontSize: "28px",
    fontWeight: 900,
    color: "#111827",
  },

  subtitle: {
    marginTop: "6px",
    fontSize: "12px",
    fontWeight: 800,
    letterSpacing: "2px",
    color: "#6b7280",
  },

  orderInfo: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },

  tableInfo: {
    textAlign: "right",
  },

  label: {
    fontSize: "11px",
    fontWeight: 800,
    color: "#6b7280",
    letterSpacing: "1px",
  },

  orderNumber: {
    marginTop: "4px",
    fontSize: "24px",
    fontWeight: 900,
    color: "#111827",
  },

  tableNumber: {
    marginTop: "4px",
    fontSize: "22px",
    fontWeight: 900,
    color: "#111827",
  },

  divider: {
    height: "1px",
    background: "#e5e7eb",
    margin: "20px 0",
  },

  customer: {
    fontSize: "15px",
    marginBottom: "18px",
    color: "#374151",
  },

  orderDetails: {
    background: "#fafafa",
    border: "1px solid #e5e7eb",
    borderRadius: "14px",
    padding: "18px",
    marginBottom: "28px",
  },

  sectionTitle: {
    fontSize: "12px",
    fontWeight: 900,
    letterSpacing: "1.5px",
    color: "#6b7280",
    marginBottom: "14px",
  },

  itemsList: {
    display: "flex",
    flexDirection: "column",
    gap: "13px",
  },

  itemRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "12px",
  },

  itemMain: {
    minWidth: 0,
  },

  itemName: {
    fontSize: "14px",
    fontWeight: 800,
    color: "#111827",
    lineHeight: 1.4,
  },

  itemMeta: {
    marginTop: "3px",
    fontSize: "12px",
    color: "#6b7280",
  },

  itemPrice: {
    fontSize: "14px",
    fontWeight: 900,
    color: "#111827",
    whiteSpace: "nowrap",
    textAlign: "right",
    paddingTop: "1px",
  },

  orderTotalRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: "16px",
    paddingTop: "14px",
    borderTop: "1px solid #e5e7eb",
  },

  orderTotalLabel: {
    fontSize: "12px",
    fontWeight: 900,
    letterSpacing: "1px",
    color: "#6b7280",
  },

  orderTotalValue: {
    fontSize: "17px",
    fontWeight: 900,
    color: "#111827",
  },

  noItems: {
    fontSize: "13px",
    color: "#6b7280",
  },

  statusBox: {
    background: "#f3f4f6",
    borderRadius: "14px",
    padding: "20px",
    marginBottom: "28px",
    textAlign: "center",
  },

  statusIcon: {
    width: "34px",
    height: "34px",
    margin: "0 auto 8px",
    borderRadius: "50%",
    background: "#111827",
    color: "#ffffff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "15px",
    fontWeight: 900,
  },

  statusTitle: {
    fontSize: "20px",
    fontWeight: 900,
    color: "#111827",
  },

  statusDescription: {
    marginTop: "6px",
    fontSize: "14px",
    color: "#6b7280",
    lineHeight: 1.5,
  },

  timeline: {
    marginTop: "8px",
  },

  timelineRow: {
    display: "flex",
    minHeight: "72px",
  },

  timelineLeft: {
    width: "36px",
    display: "flex",
    alignItems: "center",
    flexDirection: "column",
  },

  circle: {
    width: "28px",
    height: "28px",
    borderRadius: "50%",
    border: "2px solid #d1d5db",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "12px",
    fontWeight: 900,
    flexShrink: 0,
    background: "#ffffff",
    color: "#ffffff",
  },

  circleActive: {
    border:
      "2px solid #111827",
    background: "#111827",
    color: "#ffffff",
  },

  circleCurrent: {
    boxShadow:
      "0 0 0 5px rgba(17,24,39,0.08)",
  },

  line: {
    width: "2px",
    flex: 1,
    background: "#e5e7eb",
    marginTop: "4px",
    marginBottom: "4px",
  },

  lineActive: {
    background: "#111827",
  },

  stepContent: {
    paddingLeft: "12px",
    paddingBottom: "20px",
  },

  stepTitle: {
    fontSize: "15px",
    fontWeight: 700,
    color: "#9ca3af",
  },

  stepTitleActive: {
    color: "#111827",
    fontWeight: 900,
  },

  stepDescription: {
    marginTop: "3px",
    fontSize: "12px",
    color: "#9ca3af",
    lineHeight: 1.4,
  },

  orderDate: {
    textAlign: "center",
    marginTop: "8px",
    fontSize: "11px",
    color: "#9ca3af",
  },

  footer: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "7px",
    marginTop: "16px",
    paddingTop: "16px",
    borderTop:
      "1px solid #e5e7eb",
    fontSize: "12px",
    color: "#6b7280",
  },

  liveDot: {
    width: "8px",
    height: "8px",
    borderRadius: "50%",
    background: "#16a34a",
    boxShadow:
      "0 0 0 3px rgba(22,163,74,0.12)",
  },

  /*
   * BACK TO MENU
   */
  backToMenuButton: {
    width: "100%",
    marginTop: "18px",
    padding: "14px 18px",
    border: "none",
    borderRadius: "12px",
    background: "#111827",
    color: "#ffffff",
    fontSize: "15px",
    fontWeight: 800,
    cursor: "pointer",
  },

  loadingContainer: {
    textAlign: "center",
    padding: "40px 0",
  },

  loadingSpinner: {
    width: "36px",
    height: "36px",
    border:
      "4px solid #e5e7eb",
    borderTop:
      "4px solid #111827",
    borderRadius: "50%",
    margin: "0 auto 16px",
    animation:
      "spin 1s linear infinite",
  },

  loadingText: {
    margin: 0,
    color: "#6b7280",
    fontSize: "14px",
  },

  errorIcon: {
    width: "56px",
    height: "56px",
    borderRadius: "50%",
    background: "#f3f4f6",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    margin: "30px auto 16px",
    fontSize: "28px",
    fontWeight: 900,
    color: "#111827",
  },

  cancelIcon: {
    width: "56px",
    height: "56px",
    borderRadius: "50%",
    background: "#f3f4f6",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    margin: "30px auto 16px",
    fontSize: "34px",
    fontWeight: 900,
    color: "#111827",
  },

  errorTitle: {
    textAlign: "center",
    margin: 0,
    fontSize: "22px",
    fontWeight: 900,
    color: "#111827",
  },

  message: {
    textAlign: "center",
    marginTop: "12px",
    fontSize: "15px",
    lineHeight: 1.5,
    color: "#374151",
  },

  smallMessage: {
    textAlign: "center",
    marginTop: "8px",
    color: "#6b7280",
    fontSize: "13px",
    lineHeight: 1.5,
  },

 cancelInfo: {
  marginTop: "22px",
  paddingTop: "16px",
  borderTop: "1px solid #e5e7eb",
  textAlign: "center",
  fontSize: "12px",
  color: "#9ca3af",
},
};