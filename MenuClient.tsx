"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
type MenuItem = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category_id: string | null;
  image_url: string | null;
  is_available: boolean;
};

type Category = {
  id: string;
  name: string;
  display_order: number | null;
  is_active: boolean | null;
  restaurant_id: string | null;
};
type MenuClientProps = {
  menuItems: MenuItem[];
  restaurantId: string;
  tableId: string;
};
export default function MenuClient({
  menuItems,
  restaurantId,
  tableId,
}: MenuClientProps) {
  const [cart, setCart] = useState<
    Record<string, number>
  >({});
  const [showCart, setShowCart] =
    useState(false);
  const [customerName, setCustomerName] =
    useState("");
  const [customerPhone, setCustomerPhone] =
    useState("");
  const [customerNote, setCustomerNote] =
    useState("");
  const [placingOrder, setPlacingOrder] =
    useState(false);
  const [orderPlaced, setOrderPlaced] =
    useState(false);
  const [orderNumber, setOrderNumber] =
    useState<number | null>(null);
  const [orderError, setOrderError] =
    useState<string | null>(null);
  const [continuingOrderNumber, setContinuingOrderNumber] =
    useState<number | null>(null);
  const [continuingAccessToken, setContinuingAccessToken] =
    useState<string | null>(null);
  const [customerAccessToken, setCustomerAccessToken] =
    useState<string | null>(null);
  const [continuingCustomerLoaded, setContinuingCustomerLoaded] =
    useState(false);
  const [orderingEnabled, setOrderingEnabled] =
    useState(true);
  const [checkingOrdering, setCheckingOrdering] =
    useState(true);
  const [restaurantOpen, setRestaurantOpen] =
    useState(true);
  const [openingTime, setOpeningTime] =
    useState("09:00");
  const [closingTime, setClosingTime] =
    useState("22:00");
  const [checkingHours, setCheckingHours] =
    useState(true);
  const [searchQuery, setSearchQuery] =
    useState("");
  const [categories, setCategories] =
    useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] =
    useState<string>("all");
  // ========================================
  // READ OPTIONAL EXISTING ORDER FROM URL
  // ========================================
  // Back to Menu carries the private customer access token.
  // A fresh QR scan has no token and therefore starts a new order.
  useEffect(() => {
    let cancelled = false;

    const loadContinuingOrder = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const token = params.get("token");

        if (!token) {
          return;
        }

        const { data, error } = await supabase.rpc(
          "get_customer_order_for_continuation",
          {
            p_access_token: token,
            p_table_id: tableId,
          }
        );

        if (cancelled) return;

        if (error) {
          console.error("Unable to load existing order:", error);
          return;
        }

        if (!data) {
          setContinuingOrderNumber(null);
          setContinuingAccessToken(null);
          setContinuingCustomerLoaded(false);
          return;
        }

        setContinuingOrderNumber(Number(data.order_number));
        setContinuingAccessToken(String(data.customer_access_token || token));
        setCustomerAccessToken(String(data.customer_access_token || token));
        setCustomerName(data.customer_name || "");
        setCustomerPhone(data.customer_phone || "");
        setContinuingCustomerLoaded(true);
      } catch (error) {
        console.error("Unable to read existing order:", error);
      }
    };

    loadContinuingOrder();

    return () => {
      cancelled = true;
    };
  }, [tableId]);

  // ========================================
  // LOAD CUSTOMER MENU CATEGORIES
  // ========================================
  useEffect(() => {
    let cancelled = false;

    const loadCategories = async () => {
      try {
        const { data, error } = await supabase
          .from("categories")
          .select("id, restaurant_id, name, display_order, is_active")
          .eq("restaurant_id", restaurantId)
          .eq("is_active", true)
          .order("display_order", { ascending: true });

        if (cancelled) return;

        if (error) {
          console.error("Unable to load menu categories:", error);
          setCategories([]);
          return;
        }

        setCategories((data || []) as Category[]);
      } catch (error) {
        if (!cancelled) {
          console.error("Unable to load menu categories:", error);
          setCategories([]);
        }
      }
    };

    loadCategories();

    return () => {
      cancelled = true;
    };
  }, [restaurantId]);

  // ========================================
  // CHECK CUSTOMER ORDERING SETTING
  // ========================================
  useEffect(() => {
    async function checkOrderingStatus() {
      try {
        const { data, error } = await supabase.rpc(
          "get_customer_restaurant_settings_v2",
          { p_restaurant_id: restaurantId }
        );
        const settingData = Array.isArray(data) ? data[0] : data;
        if (error) {
          console.error(
            "Ordering setting error:",
            error
          );
          // Keep ordering enabled if the
          // settings table cannot be read.
          setOrderingEnabled(true);
          return;
        }
        setOrderingEnabled(
          settingData?.customer_ordering_enabled ??
            true
        );
      } catch (error) {
        console.error(
          "Ordering setting error:",
          error
        );
        setOrderingEnabled(true);
      } finally {
        setCheckingOrdering(false);
      }
    }
    checkOrderingStatus();
  }, []);
  // ========================================
  // CHECK RESTAURANT OPENING HOURS
  // ========================================
  const isRestaurantWithinHours = (
    openTime: string,
    closeTime: string
  ) => {
    const now = new Date();
    const currentMinutes =
      now.getHours() * 60 + now.getMinutes();
    const [openHour, openMinute] = openTime
      .split(":")
      .map(Number);
    const [closeHour, closeMinute] = closeTime
      .split(":")
      .map(Number);
    const openMinutes =
      openHour * 60 + openMinute;
    const closeMinutes =
      closeHour * 60 + closeMinute;
    if (openMinutes === closeMinutes) {
      return true;
    }
    if (openMinutes < closeMinutes) {
      return (
        currentMinutes >= openMinutes &&
        currentMinutes < closeMinutes
      );
    }
    // Overnight hours, e.g. 18:00 - 02:00.
    return (
      currentMinutes >= openMinutes ||
      currentMinutes < closeMinutes
    );
  };
  useEffect(() => {
    async function checkRestaurantHours() {
      try {
        const { data, error } = await supabase.rpc(
          "get_customer_restaurant_settings_v2",
          { p_restaurant_id: restaurantId }
        );
        const settingData = Array.isArray(data) ? data[0] : data;
        if (error) {
          console.error(
            "Opening hours error:",
            error
          );
          setRestaurantOpen(true);
          return;
        }
        const open =
          settingData?.opening_time?.slice(0, 5) ||
          "09:00";
        const close =
          settingData?.closing_time?.slice(0, 5) ||
          "22:00";
        setOpeningTime(open);
        setClosingTime(close);
        setRestaurantOpen(
          isRestaurantWithinHours(open, close)
        );
      } catch (error) {
        console.error(
          "Opening hours error:",
          error
        );
        setRestaurantOpen(true);
      } finally {
        setCheckingHours(false);
      }
    }
    checkRestaurantHours();
    const interval = setInterval(
      checkRestaurantHours,
      60000
    );
    return () => clearInterval(interval);
  }, []);
  const canOrder =
    orderingEnabled && restaurantOpen;
  useEffect(() => {
    if (!canOrder && showCart) {
      setShowCart(false);
    }
  }, [canOrder, showCart]);
  // ========================================
  // ADD TO CART
  // ========================================
  const addToCart = (itemId: string) => {
    if (!canOrder) {
      return;
    }
    setCart((currentCart) => ({
      ...currentCart,
      [itemId]:
        (currentCart[itemId] || 0) + 1,
    }));
  };
  // ========================================
  // REMOVE FROM CART
  // ========================================
  const removeFromCart = (
    itemId: string
  ) => {
    setCart((currentCart) => {
      const newCart = {
        ...currentCart,
      };
      if (!newCart[itemId]) {
        return newCart;
      }
      if (newCart[itemId] === 1) {
        delete newCart[itemId];
      } else {
        newCart[itemId] -= 1;
      }
      return newCart;
    });
  };
  // ========================================
  // TOTAL ITEMS
  // ========================================
  const totalItems =
    Object.values(cart).reduce(
      (total, quantity) =>
        total + quantity,
      0
    );
  // ========================================
  // TOTAL PRICE
  // ========================================
  const totalPrice =
    menuItems.reduce(
      (total, item) => {
        const quantity =
          cart[item.id] || 0;
        return (
          total +
          Number(item.price) *
            quantity
        );
      },
      0
    );
  // ========================================
  // CART ITEMS
  // ========================================
  const cartItems =
    menuItems.filter(
      (item) =>
        (cart[item.id] || 0) > 0
    );

  // ========================================
  // PLACE ORDER
  // ========================================
  const placeOrder = async () => {
    if (cartItems.length === 0) {
      return;
    }

    if (!canOrder) {
      setOrderError(
        !orderingEnabled
          ? "Ordering is currently closed. Please contact The Bawre House team."
          : "The Bawre House is currently closed. Please order during our opening hours."
      );
      setShowCart(false);
      return;
    }

    if (placingOrder) {
      return;
    }

    setOrderError(null);

    // Re-check the single source of truth immediately before checkout.
    try {
      const { data, error } = await supabase.rpc(
        "get_customer_restaurant_settings_v2",
        { p_restaurant_id: restaurantId }
      );

      if (error) {
        throw new Error("Unable to verify restaurant settings.");
      }

      const settingData = Array.isArray(data) ? data[0] : data;
      const isOrderingEnabled =
        settingData?.customer_ordering_enabled ?? true;
      const open =
        settingData?.opening_time?.slice(0, 5) ||
        openingTime ||
        "09:00";
      const close =
        settingData?.closing_time?.slice(0, 5) ||
        closingTime ||
        "22:00";
      const isRestaurantOpen = isRestaurantWithinHours(open, close);

      setOpeningTime(open);
      setClosingTime(close);
      setRestaurantOpen(isRestaurantOpen);
      setOrderingEnabled(isOrderingEnabled);

      if (!isOrderingEnabled) {
        setShowCart(false);
        setOrderError(
          "Ordering is currently closed. Please contact The Bawre House team."
        );
        return;
      }

      if (!isRestaurantOpen) {
        setShowCart(false);
        setOrderError(
          `The Bawre House is currently closed. Please order between ${open} and ${close}.`
        );
        return;
      }
    } catch (error) {
      console.error("Unable to verify ordering status:", error);
      setOrderError(
        error instanceof Error
          ? error.message
          : "Unable to verify ordering status."
      );
      return;
    }

    if (!customerName.trim()) {
      setOrderError("Please enter your name.");
      return;
    }

    const cleanedPhone = customerPhone.replace(/\D/g, "");

    if (cleanedPhone.length !== 10) {
      setOrderError("Please enter a valid 10-digit mobile number.");
      return;
    }

    setPlacingOrder(true);
    setOrderError(null);

    try {
      const orderItems = cartItems.map((item) => ({
        menu_item_id: item.id,
        quantity: cart[item.id] || 0,
      }));

      let data: any;
      let error: any;

      if (continuingAccessToken) {
        const result = await supabase.rpc(
          "continue_customer_order",
          {
            p_access_token: continuingAccessToken,
            p_restaurant_id: restaurantId,
            p_table_id: tableId,
            p_customer_note: customerNote.trim() || null,
            p_items: orderItems,
          }
        );
        data = result.data;
        error = result.error;
      } else {
        const result = await supabase.rpc(
          "create_customer_order",
          {
            p_restaurant_id: restaurantId,
            p_table_id: tableId,
            p_customer_name: customerName.trim(),
            p_customer_phone: cleanedPhone,
            p_customer_note: customerNote.trim() || null,
            p_items: orderItems,
          }
        );
        data = result.data;
        error = result.error;
      }

      if (error) {
        throw new Error(error.message);
      }

      if (!data) {
        throw new Error("Unable to place order.");
      }

      const newAccessToken = data.customer_access_token
        ? String(data.customer_access_token)
        : continuingAccessToken;

      setCustomerAccessToken(newAccessToken || null);
      setContinuingAccessToken(newAccessToken || null);
      setContinuingOrderNumber(Number(data.order_number));
      setOrderNumber(Number(data.order_number));
      setOrderPlaced(true);
      setShowCart(false);
      setCart({});
      setCustomerNote("");
    } catch (error) {
      console.error("Order error:", error);
      setOrderError(
        error instanceof Error
          ? error.message
          : "Unable to place order."
      );
    } finally {
      setPlacingOrder(false);
    }
  };

  // ========================================
  // ORDER CONFIRMED SCREEN
  // ========================================
  if (orderPlaced) {
    return (
      <div
        style={{
          backgroundColor:
            "white",
          borderRadius: "18px",
          padding:
            "40px 25px",
          textAlign: "center",
          boxShadow:
            "0 8px 30px rgba(0,0,0,0.08)",
        }}
      >
        <div
          style={{
            width: "70px",
            height: "70px",
            borderRadius:
              "50%",
            backgroundColor:
              "#dcfce7",
            color: "#15803d",
            display: "flex",
            alignItems:
              "center",
            justifyContent:
              "center",
            fontSize: "36px",
            margin:
              "0 auto 20px",
          }}
        >
          ✓
        </div>
        <h2
          style={{
            margin:
              "0 0 10px",
            fontSize: "28px",
            color: "#111827",
          }}
        >
          Order Confirmed
        </h2>
        <p
          style={{
            color: "#6b7280",
            fontSize: "16px",
          }}
        >
          Your order has been
          sent to The Bawre House.
        </p>
        {orderNumber && (
          <div
            style={{
              marginTop:
                "20px",
              padding: "15px",
              backgroundColor:
                "#f3f4f6",
              borderRadius:
                "10px",
            }}
          >
            <div
              style={{
                fontSize: "13px",
                color: "#6b7280",
              }}
            >
              ORDER NUMBER
            </div>
            <strong
              style={{
                display: "block",
                fontSize: "24px",
                marginTop: "5px",
                color: "#111827",
              }}
            >
              #{orderNumber}
            </strong>
          </div>
        )}
        <p
          style={{
            marginTop:
              "25px",
            color: "#15803d",
            fontWeight: "600",
          }}
        >
          Please wait. Your food
          is being prepared.
        </p>

        {orderNumber && customerAccessToken && (
          <button
            type="button"
            onClick={() => {
              window.location.href = `/order-status/${customerAccessToken}`;
            }}
            style={{
              width: "100%",
              marginTop: "20px",
              padding: "15px 18px",
              border: "none",
              borderRadius: "10px",
              backgroundColor: "#111827",
              color: "white",
              fontSize: "16px",
              fontWeight: "700",
              cursor: "pointer",
            }}
          >
            View Order Status
          </button>
        )}
      </div>
    );
  }
  // ========================================
  // SEARCH MENU
  // ========================================
  const filteredMenuItems = menuItems.filter((item) => {
    const query = searchQuery.trim().toLowerCase();

    const matchesSearch =
      !query ||
      item.name.toLowerCase().includes(query) ||
      (item.description || "").toLowerCase().includes(query);

    const matchesCategory =
      selectedCategory === "all" ||
      item.category_id === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  // ========================================
  // MAIN MENU
  // ========================================
  return (
    <>
      {/* ====================================
          ORDERING CLOSED BANNER
      ==================================== */}
      {!checkingOrdering &&
        !checkingHours &&
        !canOrder && (
          <div
            style={{
              background:
                "#fff7ed",
              border:
                "1px solid #fed7aa",
              color: "#9a3412",
              borderRadius:
                "16px",
              padding:
                "20px",
              marginBottom:
                "20px",
              textAlign:
                "center",
              boxShadow:
                "0 4px 15px rgba(0,0,0,0.05)",
            }}
          >
            <div
              style={{
                fontSize:
                  "30px",
                marginBottom:
                  "8px",
              }}
            >
              🔒
            </div>
            <div
              style={{
                fontSize:
                  "20px",
                fontWeight:
                  "900",
                marginBottom:
                  "6px",
              }}
            >
              {!orderingEnabled
                ? "Ordering Currently Closed"
                : "The Bawre House is Currently Closed"}
            </div>
            <div
              style={{
                fontSize:
                  "14px",
                color:
                  "#9a3412",
              }}
            >
              You can still view
              our menu, but
              online ordering is
              currently unavailable.
              Please contact our
              staff.
              {orderingEnabled && (
                <>
                  <br />
                  <br />
                  Opening hours: {openingTime} - {closingTime}
                </>
              )}
            </div>
          </div>
        )}
      {/* ====================================
          MENU SEARCH
      ==================================== */}
      {menuItems.length > 0 && (
        <div
          style={{
            position: "relative",
            marginBottom: "20px",
          }}
        >
          <div
            style={{
              position: "relative",
              display: "flex",
              alignItems: "center",
            }}
          >
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                left: "16px",
                fontSize: "18px",
                pointerEvents: "none",
              }}
            >
              🔍
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search menu items..."
              aria-label="Search menu items"
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "14px 48px 14px 46px",
                border: "1px solid #d1d5db",
                borderRadius: "14px",
                backgroundColor: "white",
                color: "#111827",
                fontSize: "16px",
                outline: "none",
                boxShadow: "0 4px 14px rgba(0,0,0,0.05)",
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear menu search"
                style={{
                  position: "absolute",
                  right: "10px",
                  width: "32px",
                  height: "32px",
                  border: "none",
                  borderRadius: "50%",
                  backgroundColor: "#f3f4f6",
                  color: "#374151",
                  fontSize: "18px",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                ×
              </button>
            )}
          </div>
        </div>
      )}

      {/* ====================================
          MENU CATEGORIES
      ==================================== */}
      {categories.length > 0 && (
        <div style={{ marginBottom: "20px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
              marginBottom: "9px",
              padding: "0 2px",
            }}
          >
            <span
              style={{
                fontSize: "13px",
                fontWeight: "800",
                color: "#374151",
              }}
            >
              Categories
            </span>
            {selectedCategory !== "all" && (
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#6b7280",
                  fontSize: "12px",
                  fontWeight: "700",
                  padding: "4px 2px",
                  cursor: "pointer",
                }}
              >
                Clear
              </button>
            )}
          </div>

          <div
            style={{
              display: "flex",
              gap: "8px",
              overflowX: "auto",
              padding: "2px 2px 6px",
              scrollbarWidth: "thin",
              WebkitOverflowScrolling: "touch",
            }}
          >
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              style={{
                flex: "0 0 auto",
                border: selectedCategory === "all"
                  ? "1px solid #111827"
                  : "1px solid #d1d5db",
                backgroundColor: selectedCategory === "all"
                  ? "#111827"
                  : "white",
                color: selectedCategory === "all"
                  ? "white"
                  : "#374151",
                borderRadius: "999px",
                padding: "9px 14px",
                fontSize: "13px",
                fontWeight: "800",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              All
            </button>

            {categories
              .filter((category) =>
                menuItems.some((item) => item.category_id === category.id)
              )
              .map((category) => {
                const active = selectedCategory === category.id;

                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setSelectedCategory(category.id)}
                    style={{
                      flex: "0 0 auto",
                      border: active
                        ? "1px solid #111827"
                        : "1px solid #d1d5db",
                      backgroundColor: active ? "#111827" : "white",
                      color: active ? "white" : "#374151",
                      borderRadius: "999px",
                      padding: "9px 14px",
                      fontSize: "13px",
                      fontWeight: "700",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      maxWidth: "220px",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                    title={category.name}
                  >
                    {category.name}
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* ====================================
          MENU
      ==================================== */}
      {menuItems.length > 0 ? (
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              marginBottom: "14px",
              padding: "0 2px",
            }}
          >
            <div>
              <div
                style={{
                  fontSize: "13px",
                  fontWeight: "800",
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: "#6b7280",
                }}
              >
                Choose your items
              </div>
              <div
                style={{
                  marginTop: "3px",
                  fontSize: "14px",
                  color: "#6b7280",
                }}
              >
                Tap Add to build your order
              </div>
            </div>
            <div
              style={{
                flexShrink: 0,
                padding: "7px 10px",
                borderRadius: "999px",
                backgroundColor: "rgba(255,255,255,0.78)",
                border: "1px solid #dbeafe",
                color: "#374151",
                fontSize: "12px",
                fontWeight: "700",
              }}
            >
              {filteredMenuItems.length === menuItems.length
                ? `${menuItems.length} items`
                : `${filteredMenuItems.length} of ${menuItems.length}`} 
            </div>
          </div>

          {filteredMenuItems.length === 0 && (
            <div
              style={{
                backgroundColor: "white",
                borderRadius: "16px",
                border: "1px solid #e5e7eb",
                padding: "30px 20px",
                marginBottom: "4px",
                textAlign: "center",
                boxShadow: "0 5px 18px rgba(0,0,0,0.055)",
              }}
            >
              <div style={{ fontSize: "28px", marginBottom: "8px" }}>🔍</div>
              <div
                style={{
                  fontSize: "17px",
                  fontWeight: "800",
                  color: "#111827",
                  marginBottom: "5px",
                }}
              >
                No menu items found
              </div>
              <div style={{ fontSize: "14px", color: "#6b7280" }}>
                Try a different search or category.
              </div>
            </div>
          )}

          <div
            style={{
              display: filteredMenuItems.length > 0 ? "grid" : "none",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: "14px",
            }}
          >
          {filteredMenuItems.map(
            (item) => {
              const quantity =
                cart[item.id] ||
                0;
              return (
                <div
                  key={item.id}
                  style={{
                    backgroundColor: "white",
                    borderRadius: "16px",
                    border: quantity > 0
                      ? "1.5px solid #111827"
                      : "1px solid #e5e7eb",
                    padding: "17px",
                    boxShadow: quantity > 0
                      ? "0 8px 22px rgba(17,24,39,0.10)"
                      : "0 5px 18px rgba(0,0,0,0.055)",
                    transition: "box-shadow 0.2s ease, border-color 0.2s ease",
                  }}
                >
                  <div>
                    {/* NAME */}
                    <h3
                      style={{
                        fontSize: "18px",
                        lineHeight: "1.25",
                        margin: "0 0 7px",
                        color: "#111827",
                        fontWeight: "800",
                      }}
                    >
                      {item.name}
                    </h3>
                    {/* DESCRIPTION */}
                    {item.description && (
                      <p
                        style={{
                          color: "#6b7280",
                          fontSize: "14px",
                          lineHeight: "1.5",
                          margin: "0 0 14px",
                          minHeight: "42px",
                        }}
                      >
                        {
                          item.description
                        }
                      </p>
                    )}
                    {/* PRICE + BUTTON */}
                    <div
                      style={{
                        display:
                          "flex",
                        justifyContent:
                          "space-between",
                        alignItems:
                          "center",
                        gap: "10px",
                        marginTop: "4px",
                      }}
                    >
                      <strong
                        style={{
                          fontSize: "18px",
                          color: "#111827",
                          fontWeight: "800",
                        }}
                      >
                        ₹
                        {
                          item.price
                        }
                      </strong>
                      {/* ORDERING CLOSED */}
                      {!canOrder ? (
                        <span
                          style={{
                            background:
                              "#f3f4f6",
                            color:
                              "#6b7280",
                            borderRadius:
                              "8px",
                            padding:
                              "10px 14px",
                            fontSize:
                              "13px",
                            fontWeight:
                              "700",
                          }}
                        >
                          Ordering Closed
                        </span>
                      ) : quantity ===
                        0 ? (
                        /* ADD */
                        <button
                          type="button"
                          onClick={() =>
                            addToCart(
                              item.id
                            )
                          }
                          style={{
                            backgroundColor:
                              "#111827",
                            color:
                              "white",
                            border:
                              "none",
                            borderRadius: "10px",
                            padding: "10px 19px",
                            fontWeight: "800",
                            minWidth: "72px",
                            cursor:
                              "pointer",
                          }}
                        >
                          Add
                        </button>
                      ) : (
                        /* QUANTITY */
                        <div
                          style={{
                            display:
                              "flex",
                            alignItems:
                              "center",
                            gap: "12px",
                            backgroundColor:
                              "#111827",
                            borderRadius:
                              "8px",
                            padding:
                              "5px 8px",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              removeFromCart(
                                item.id
                              )
                            }
                            style={{
                              width: "34px",
                              height: "34px",
                              border:
                                "none",
                              borderRadius:
                                "6px",
                              backgroundColor:
                                "white",
                              color:
                                "#111827",
                              fontSize:
                                "20px",
                              cursor:
                                "pointer",
                            }}
                          >
                            −
                          </button>
                          <span
                            style={{
                              color:
                                "white",
                              fontWeight:
                                "700",
                              minWidth:
                                "20px",
                              textAlign:
                                "center",
                            }}
                          >
                            {
                              quantity
                            }
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              addToCart(
                                item.id
                              )
                            }
                            style={{
                              width: "34px",
                              height: "34px",
                              border:
                                "none",
                              borderRadius:
                                "6px",
                              backgroundColor:
                                "white",
                              color:
                                "#111827",
                              fontSize:
                                "20px",
                              cursor:
                                "pointer",
                            }}
                          >
                            +
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            }
          )}
        </div>
        </div>
      ) : (
        <div
          style={{
            backgroundColor:
              "white",
            padding: "30px",
            borderRadius:
              "16px",
            textAlign:
              "center",
            color:
              "#6b7280",
          }}
        >
          No menu items
          available.
        </div>
      )}
      {/* ====================================
          BOTTOM CART BAR
      ==================================== */}
      {totalItems > 0 &&
        canOrder && (
          <div
            style={{
              position:
                "fixed",
              bottom: "14px",
              left: "50%",
              transform: "translateX(-50%)",
              width: "min(560px, calc(100% - 20px))",
              boxSizing: "border-box",
              backgroundColor:
                "#111827",
              color: "white",
              borderRadius: "16px",
              padding: "12px 14px",
              display:
                "flex",
              justifyContent:
                "space-between",
              alignItems:
                "center",
              boxShadow:
                "0 8px 30px rgba(0,0,0,0.25)",
              zIndex: 1000,
            }}
          >
            <div>
              <div
                style={{
                  fontWeight:
                    "700",
                }}
              >
                {totalItems}{" "}
                {totalItems ===
                1
                  ? "item"
                  : "items"}
              </div>
              <div
                style={{
                  fontSize:
                    "14px",
                  color:
                    "#d1d5db",
                  marginTop:
                    "3px",
                }}
              >
                Total: ₹
                {totalPrice}
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setShowCart(true)
              }
              style={{
                backgroundColor:
                  "white",
                color:
                  "#111827",
                border:
                  "none",
                borderRadius:
                  "8px",
                padding:
                  "12px 20px",
                fontWeight:
                  "700",
                cursor:
                  "pointer",
              }}
            >
              View Cart
            </button>
          </div>
        )}
      {/* ====================================
          CART MODAL
      ==================================== */}
      {showCart && (
        <div
          style={{
            position:
              "fixed",
            inset: 0,
            backgroundColor:
              "rgba(0,0,0,0.55)",
            display:
              "flex",
            alignItems:
              "center",
            justifyContent:
              "center",
            padding: "12px",
            zIndex: 2000,
          }}
        >
          <div
            style={{
              backgroundColor:
                "white",
              width:
                "min(100%, 600px)",
              maxHeight:
                "90vh",
              overflowY:
                "auto",
              borderRadius: "18px",
              padding: "20px",
              boxShadow:
                "0 20px 50px rgba(0,0,0,0.3)",
            }}
          >
            {/* CART HEADER */}
            <div
              style={{
                display:
                  "flex",
                justifyContent:
                  "space-between",
                alignItems:
                  "center",
                marginBottom:
                  "20px",
              }}
            >
              <h2
                style={{
                  margin: 0,
                  fontSize: "24px",
                  color:
                    "#111827",
                }}
              >
                Your Cart
              </h2>
              <button
                type="button"
                onClick={() =>
                  setShowCart(
                    false
                  )
                }
                style={{
                  border:
                    "none",
                  backgroundColor:
                    "#f3f4f6",
                  width:
                    "36px",
                  height:
                    "36px",
                  borderRadius:
                    "50%",
                  fontSize:
                    "20px",
                  cursor:
                    "pointer",
                }}
              >
                ×
              </button>
            </div>
            {/* CART ITEMS */}
            {cartItems.map(
              (item) => {
                const quantity =
                  cart[
                    item.id
                  ];
                const itemTotal =
                  Number(
                    item.price
                  ) *
                  quantity;
                return (
                  <div
                    key={
                      item.id
                    }
                    style={{
                      display:
                        "flex",
                      justifyContent:
                        "space-between",
                      alignItems:
                        "center",
                      padding:
                        "16px 0",
                      borderBottom:
                        "1px solid #e5e7eb",
                      gap: "15px",
                    }}
                  >
                    <div>
                      <h3
                        style={{
                          margin:
                            "0 0 5px",
                          fontSize: "18px",
                          color: "#111827",
                          fontWeight: "800",
                        }}
                      >
                        {
                          item.name
                        }
                      </h3>
                      <div
                        style={{
                          color:
                            "#6b7280",
                          fontSize:
                            "14px",
                        }}
                      >
                        ₹
                        {
                          item.price
                        }{" "}
                        ×{" "}
                        {
                          quantity
                        }
                      </div>
                    </div>
                    <div
                      style={{
                        display:
                          "flex",
                        alignItems:
                          "center",
                        gap: "10px",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          removeFromCart(
                            item.id
                          )
                        }
                        style={{
                          width:
                            "30px",
                          height:
                            "30px",
                          border:
                            "1px solid #d1d5db",
                          backgroundColor:
                            "white",
                          color:
                            "#111827",
                          borderRadius:
                            "6px",
                          cursor:
                            "pointer",
                        }}
                      >
                        −
                      </button>
                      <strong>
                        {
                          quantity
                        }
                      </strong>
                      <button
                        type="button"
                        onClick={() =>
                          addToCart(
                            item.id
                          )
                        }
                        style={{
                          width:
                            "30px",
                          height:
                            "30px",
                          border:
                            "1px solid #d1d5db",
                          backgroundColor:
                            "white",
                          color:
                            "#111827",
                          borderRadius:
                            "6px",
                          cursor:
                            "pointer",
                        }}
                      >
                        +
                      </button>
                      <strong
                        style={{
                          minWidth:
                            "65px",
                          textAlign:
                            "right",
                          color:
                            "#111827",
                        }}
                      >
                        ₹
                        {
                          itemTotal
                        }
                      </strong>
                    </div>
                  </div>
                );
              }
            )}
            {/* TOTAL */}
            <div
              style={{
                display:
                  "flex",
                justifyContent:
                  "space-between",
                fontSize:
                  "20px",
                fontWeight:
                  "700",
                marginTop:
                  "24px",
                paddingTop:
                  "18px",
                borderTop:
                  "2px solid #111827",
                color:
                  "#111827",
              }}
            >
              <span>
                Total
              </span>
              <span>
                ₹
                {
                  totalPrice
                }
              </span>
            </div>
            {/* CUSTOMER DETAILS */}
            {!continuingCustomerLoaded && (
            <div
              style={{
                marginTop:
                  "25px",
                paddingTop:
                  "20px",
                borderTop:
                  "1px solid #e5e7eb",
              }}
            >
              <h3
                style={{
                  margin:
                    "0 0 15px",
                  fontSize:
                    "20px",
                  color:
                    "#111827",
                }}
              >
                Customer Details
              </h3>
              {/* NAME */}
              <label
                style={{
                  display:
                    "block",
                  fontSize:
                    "14px",
                  fontWeight:
                    "600",
                  marginBottom:
                    "7px",
                  color:
                    "#111827",
                }}
              >
                Name *
              </label>
              <input
                type="text"
                value={
                  customerName
                }
                onChange={(e) =>
                  setCustomerName(
                    e.target
                      .value
                  )
                }
                placeholder="Enter your name"
                maxLength={
                  80
                }
                style={{
                  width:
                    "100%",
                  boxSizing:
                    "border-box",
                  padding: "14px 13px",
                  minHeight: "48px",
                  border:
                    "1px solid #d1d5db",
                  borderRadius:
                    "10px",
                  fontSize:
                    "16px",
                  marginBottom:
                    "15px",
                  outline:
                    "none",
                  color:
                    "#111827",
                  backgroundColor:
                    "#ffffff",
                }}
              />
              {/* MOBILE */}
              <label
                style={{
                  display:
                    "block",
                  fontSize:
                    "14px",
                  fontWeight:
                    "600",
                  marginBottom:
                    "7px",
                  color:
                    "#111827",
                }}
              >
                Mobile Number *
              </label>
              <input
                type="tel"
                value={
                  customerPhone
                }
                onChange={(e) =>
                  setCustomerPhone(
                    e.target.value
                      .replace(
                        /\D/g,
                        ""
                      )
                      .slice(
                        0,
                        10
                      )
                  )
                }
                placeholder="10-digit mobile number"
                inputMode="numeric"
                maxLength={
                  10
                }
                style={{
                  width:
                    "100%",
                  boxSizing:
                    "border-box",
                  padding: "14px 13px",
                  minHeight: "48px",
                  border:
                    "1px solid #d1d5db",
                  borderRadius:
                    "10px",
                  fontSize:
                    "16px",
                  marginBottom:
                    "15px",
                  outline:
                    "none",
                  color:
                    "#111827",
                  backgroundColor:
                    "#ffffff",
                }}
              />
              {/* SPECIAL REQUEST */}
              <label
                style={{
                  display:
                    "block",
                  fontSize:
                    "14px",
                  fontWeight:
                    "600",
                  marginBottom:
                    "7px",
                  color:
                    "#111827",
                }}
              >
                Special Request{" "}
                <span
                  style={{
                    fontWeight:
                      "400",
                    color:
                      "#6b7280",
                  }}
                >
                  (Optional)
                </span>
              </label>
              <textarea
                value={
                  customerNote
                }
                onChange={(e) =>
                  setCustomerNote(
                    e.target
                      .value
                  )
                }
                placeholder="Any special request? e.g. Less spicy, no onion..."
                maxLength={
                  250
                }
                rows={3}
                style={{
                  width:
                    "100%",
                  boxSizing:
                    "border-box",
                  padding: "14px 13px",
                  minHeight: "48px",
                  border:
                    "1px solid #d1d5db",
                  borderRadius:
                    "10px",
                  fontSize:
                    "16px",
                  resize:
                    "vertical",
                  fontFamily:
                    "Arial, sans-serif",
                  color:
                    "#111827",
                  backgroundColor:
                    "#ffffff",
                }}
              />
            </div>
            )}
            {continuingCustomerLoaded && (
              <div
                style={{
                  marginTop: "25px",
                  padding: "14px 16px",
                  borderRadius: "10px",
                  backgroundColor: "#f3f4f6",
                  color: "#374151",
                  fontSize: "14px",
                  lineHeight: "1.5",
                }}
              >
                Continuing your existing order #{continuingOrderNumber}.
                <br />
                Your customer details are already saved.
              </div>
            )}
            {/* ERROR */}
            {orderError && (
              <div
                style={{
                  marginTop:
                    "15px",
                  padding:
                    "12px",
                  backgroundColor:
                    "#fee2e2",
                  color:
                    "#991b1b",
                  borderRadius:
                    "8px",
                  fontSize:
                    "14px",
                }}
              >
                {
                  orderError
                }
              </div>
            )}
            {/* PLACE ORDER */}
            <button
              type="button"
              onClick={
                placeOrder
              }
              disabled={
                placingOrder ||
                !canOrder
              }
              style={{
                width:
                  "100%",
                marginTop:
                  "20px",
                padding:
                  "15px",
                border:
                  "none",
                borderRadius:
                  "10px",
                backgroundColor:
                  placingOrder ||
                  !canOrder
                    ? "#9ca3af"
                    : "#111827",
                color:
                  "white",
                fontSize:
                  "16px",
                fontWeight:
                  "700",
                cursor:
                  placingOrder ||
                  !canOrder
                    ? "not-allowed"
                    : "pointer",
              }}
            >
              {placingOrder
                ? "Placing Order..."
                : !canOrder
                ? "Ordering Closed"
                : "Place Order"}
            </button>
            {/* CONTINUE SHOPPING */}
            <button
              type="button"
              onClick={() =>
                setShowCart(
                  false
                )
              }
              disabled={
                placingOrder
              }
              style={{
                width:
                  "100%",
                marginTop:
                  "10px",
                padding:
                  "13px",
                border:
                  "1px solid #d1d5db",
                borderRadius:
                  "10px",
                backgroundColor:
                  "white",
                color:
                  "#111827",
                fontSize:
                  "15px",
                fontWeight:
                  "600",
                cursor:
                  placingOrder
                    ? "not-allowed"
                    : "pointer",
              }}
            >
              Continue Shopping
            </button>
          </div>
        </div>
      )}
    </>
  );
}
