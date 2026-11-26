import React, { useEffect, useState } from "react";
import axios from "axios";
import { io } from "socket.io-client";
import {
  LayoutDashboard, ShoppingBag, Utensils, ChefHat, Package,
  BarChart3, LogOut, Moon, Sun, Search, Plus, Minus, Trash2,
  Clock, RefreshCw, QrCode, CheckCircle, Camera, CreditCard,
  Timer, X, TrendingUp, IndianRupee, Activity,
  MessageCircle, Send, Bot, Sparkles, Eye, EyeOff,
  ArrowRight, ShieldCheck, Zap
} from "lucide-react";

import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, PieChart, Pie, Cell, Legend
} from "recharts";

import "bootstrap/dist/css/bootstrap.min.css";
import "./index.css";

const SERVER = import.meta.env.VITE_API_URL || "http://localhost:5000";
const API = axios.create({ baseURL: SERVER + "/api" });

const money = n => "₹" + Number(n || 0).toLocaleString("en-IN", {
  maximumFractionDigits: 0
});

const PIE_COLORS = ["#f97316", "#3b82f6", "#8b5cf6", "#06b6d4", "#10b981", "#ef4444"];

const EMPTY_ANALYTICS = {
  totalOrders: 0,
  completedOrders: 0,
  totalSales: 0,
  averageOrderValue: 0,
  sales: [],
  statuses: [],
  topFoods: []
};

const FOOD_IMAGES = {
  snacks: "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=700",
  fastfood: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=700",
  beverages: "https://images.unsplash.com/photo-1544145945-f90425340c7e?w=700",
  desserts: "https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=700",
  meals: "https://images.unsplash.com/photo-1547592180-85f173990554?w=700",
  default: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=700"
};

function foodImage(food) {
  const category = String(food.category || "").toLowerCase().replace(/[\s_-]/g, "");
  return food.image || FOOD_IMAGES[category] || FOOD_IMAGES.default;
}

function FoodImage({ food, className = "" }) {
  const [src, setSrc] = useState(foodImage(food));

  useEffect(() => {
    setSrc(foodImage(food));
  }, [food.image, food.category]);

  return (
    <img
      className={className}
      src={src}
      alt={food.name}
      loading="lazy"
      onError={() => {
        if (src !== FOOD_IMAGES.default) setSrc(FOOD_IMAGES.default);
      }}
    />
  );
}

function App() {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("sc_user"));
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState(localStorage.getItem("sc_token") || "");
  const [dark, setDark] = useState(localStorage.getItem("sc_dark") === "true");
  const [page, setPage] = useState("Dashboard");
  const [foods, setFoods] = useState([]);
  const [orders, setOrders] = useState([]);
  const [cart, setCart] = useState([]);
  const [report, setReport] = useState({});
  const [analytics, setAnalytics] = useState(EMPTY_ANALYTICS);
  const [analyticsRange, setAnalyticsRange] = useState("7d");
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [message, setMessage] = useState("");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [registerMode, setRegisterMode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [timer, setTimer] = useState(Date.now());
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentMode, setPaymentMode] = useState("UPI_DEMO");
  const [scanToken, setScanToken] = useState("");
  const [scanResult, setScanResult] = useState("");
  const [manualMinutes, setManualMinutes] = useState({});

  const [foodForm, setFoodForm] = useState({
    name: "",
    category: "Snacks",
    price: "",
    image: "",
    stock: 50,
    preparationMinutes: 10
  });

  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState([
    {
      from: "bot",
      text: "Hello! 👋 Welcome to SmartCanteen Help. Ask me about orders, menu, payment, preparation time or pickup."
    }
  ]);

  const headers = { Authorization: `Bearer ${token}` };
  const isAdmin = user?.role === "admin";

  // DARK MODE
  useEffect(() => {
    document.body.classList.toggle("dark-mode", dark);
    localStorage.setItem("sc_dark", dark);
  }, [dark]);

  // LOAD DATA
  async function loadData() {
    if (!token || !user) return;

    try {
      const f = await API.get("/foods");
      setFoods(Array.isArray(f.data) ? f.data : []);

      if (user.role === "admin") {
        setAnalyticsLoading(true);

        const [o, r] = await Promise.all([
          API.get("/orders", { headers }),
          API.get("/reports", { headers })
        ]);

        setOrders(Array.isArray(o.data) ? o.data : []);
        setReport(r.data || {});

        try {
          const a = await API.get("/reports/analytics", {
            headers,
            params: { range: analyticsRange }
          });

          const data = a.data || {};
          setAnalytics({
            ...EMPTY_ANALYTICS,
            ...data,
            sales: Array.isArray(data.sales) ? data.sales : [],
            statuses: Array.isArray(data.statuses)
              ? data.statuses.map(item => ({
                  name: item.name || item.status || "Other",
                  value: Number(item.value ?? item.count ?? 0)
                }))
              : [],
            topFoods: Array.isArray(data.topFoods) ? data.topFoods : []
          });
        } catch (analyticsError) {
          console.log("Analytics could not load:", analyticsError);
          setAnalytics(EMPTY_ANALYTICS);
        } finally {
          setAnalyticsLoading(false);
        }
      } else {
        const o = await API.get("/orders/my", { headers });
        setOrders(Array.isArray(o.data) ? o.data : []);
      }
    } catch (e) {
      console.log("Load data error:", e);
      setAnalyticsLoading(false);
      setMessage(e.response?.data?.message || "Unable to load data. Please refresh.");
    }
  }

  // SOCKET + TIMER
  useEffect(() => {
    if (!token || !user) return;

    loadData();

    const socket = io(SERVER, { auth: { token } });
    socket.on("new-order", loadData);
    socket.on("order-update", loadData);
    socket.on("food-updated", loadData);

    const interval = setInterval(() => setTimer(Date.now()), 1000);

    return () => {
      socket.disconnect();
      clearInterval(interval);
    };
  }, [token, user, analyticsRange]);

  // AUTHENTICATION
  async function authenticate(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      const url = registerMode ? "/register" : "/login";
      const body = registerMode ? { name, email, password } : { email, password };
      const response = await API.post(url, body);

      if (registerMode) {
        setMessage("Registration successful! Please login.");
        setRegisterMode(false);
        setPassword("");
      } else {
        localStorage.setItem("sc_token", response.data.token);
        localStorage.setItem("sc_user", JSON.stringify(response.data.user));
        setToken(response.data.token);
        setUser(response.data.user);
        setPage("Dashboard");
        setPassword("");
      }
    } catch (e) {
      setMessage(e.response?.data?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  // LOGOUT
  function logout() {
    localStorage.removeItem("sc_token");
    localStorage.removeItem("sc_user");
    setToken("");
    setUser(null);
    setOrders([]);
    setCart([]);
    setFoods([]);
    setAnalytics(EMPTY_ANALYTICS);
    setPage("Dashboard");
    setChatOpen(false);
  }

  // CART
  function addToCart(food) {
    if (!food.available || food.stock < 1) {
      setMessage("This food is currently unavailable.");
      return;
    }

    setCart(old => {
      const found = old.find(i => i._id === food._id);
      if (found) {
        if (found.qty >= food.stock) {
          setMessage("Maximum available quantity reached.");
          return old;
        }
        return old.map(i => i._id === food._id ? { ...i, qty: i.qty + 1 } : i);
      }
      return [...old, { ...food, qty: 1 }];
    });

    setMessage(food.name + " added to cart");
  }

  function changeQty(id, amount) {
    setCart(old =>
      old.map(i => i._id === id
        ? { ...i, qty: Math.min(i.qty + amount, i.stock) }
        : i
      ).filter(i => i.qty > 0)
    );
  }

  const total = cart.reduce((sum, i) => sum + i.price * i.qty, 0);

  // PLACE ORDER
  async function placeOrder(method = "COD") {
    if (!cart.length) return;
    setLoading(true);

    try {
      await API.post("/orders", {
        items: cart.map(i => ({ foodId: i._id, qty: i.qty })),
        paymentMethod: method
      }, { headers });

      setCart([]);
      setPaymentOpen(false);
      setMessage(
        method === "UPI_DEMO"
          ? "Demo payment successful! Order placed. No real payment was made."
          : "Order placed successfully! Cash on Delivery selected."
      );
      setPage("My Orders");
      await loadData();
    } catch (e) {
      setMessage(e.response?.data?.message || "Order could not be placed");
    } finally {
      setLoading(false);
    }
  }

  // UPDATE ORDER
  async function updateStatus(id, status, minutes, mode) {
    try {
      const payload = { status };
      if (minutes !== undefined) payload.preparationMinutes = Number(minutes);
      if (mode) payload.preparationMode = mode;

      await API.put(`/orders/${id}`, payload, { headers });
      setMessage("Order and preparation timer updated successfully.");
      await loadData();
    } catch (e) {
      setMessage(e.response?.data?.message || "Order update failed");
    }
  }

  // ADD FOOD
  async function addFood(e) {
    e.preventDefault();

    try {
      await API.post("/foods", {
        ...foodForm,
        price: Number(foodForm.price),
        stock: Number(foodForm.stock),
        preparationMinutes: Number(foodForm.preparationMinutes),
        available: true
      }, { headers });

      setFoodForm({
        name: "", category: "Snacks", price: "", image: "",
        stock: 50, preparationMinutes: 10
      });

      setMessage("Food added successfully");
      await loadData();
    } catch (e) {
      setMessage(e.response?.data?.message || "Unable to add food");
    }
  }

  // SEED FOODS
  async function addAllFoods() {
    if (!window.confirm("Add all 12 sample food items to your menu? Existing items will not be duplicated.")) return;

    setSeeding(true);
    try {
      const response = await API.post("/foods/seed", {}, { headers });
      setMessage(response.data.message);
      await loadData();
    } catch (e) {
      setMessage(e.response?.data?.message || "Unable to add sample foods");
    } finally {
      setSeeding(false);
    }
  }

  // DELETE FOOD
  async function deleteFood(id) {
    if (!window.confirm("Delete this food item?")) return;

    try {
      await API.delete(`/foods/${id}`, { headers });
      setMessage("Food deleted");
      await loadData();
    } catch (e) {
      setMessage(e.response?.data?.message || "Unable to delete food");
    }
  }

  // FOOD AVAILABILITY
  async function toggleAvailability(food) {
    try {
      await API.put(`/foods/${food._id}`, { available: !food.available }, { headers });
      await loadData();
    } catch {
      setMessage("Unable to update availability");
    }
  }

  const filteredFoods = foods.filter(f =>
    f.name.toLowerCase().includes(search.toLowerCase()) &&
    (category === "All" || f.category === category)
  );

  const categories = ["All", ...new Set(foods.map(f => f.category).filter(Boolean))];

  // PREPARATION TIMER
  function remainingTime(order) {
    if (order.status === "Ready") return "Ready for pickup";
    if (order.status === "Completed") return "Order completed";
    if (order.status === "Rejected") return "Order cancelled";
    if (!order.estimatedReadyAt) return "Waiting for kitchen";

    const seconds = Math.max(
      0,
      Math.floor((new Date(order.estimatedReadyAt).getTime() - timer) / 1000)
    );

    if (seconds === 0) return "Updating order status...";
    return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  }

  // PICKUP TOKEN VERIFICATION
  async function verifyDemoPickup() {
    if (!scanToken.trim()) {
      setScanResult("Please enter a pickup token.");
      return;
    }

    try {
      const response = await API.post(
        "/orders/verify-pickup",
        { pickupToken: scanToken.trim().toUpperCase() },
        { headers }
      );

      setScanResult("success:" + response.data.message);
      setScanToken("");
      await loadData();
    } catch (e) {
      setScanResult(e.response?.data?.message || "Invalid pickup token.");
    }
  }

  // CHATBOT FAQ
  function getBotReply(question) {
    const q = question.toLowerCase();

    if (/hello|hi|hey|good morning|good evening/.test(q)) {
      return `Hello ${user?.name || "there"}! 😊 How can I help you with SmartCanteen today?`;
    }

    if (/order status|track|where.*order|my order|status/.test(q)) {
      if (isAdmin) {
        const pending = orders.filter(o => o.status === "Pending").length;
        const preparing = orders.filter(o => o.status === "Preparing").length;
        const ready = orders.filter(o => o.status === "Ready").length;
        return `Here is your live order summary:\n• Pending: ${pending}\n• Preparing: ${preparing}\n• Ready: ${ready}\nOpen Live Orders or Kitchen to manage them.`;
      }
      if (!orders.length) return "You don't have any orders yet. Browse the Menu, add food to your cart and place an order.";
      const latest = orders[0];
      return `Your latest order is currently "${latest.status}".\nPickup token: ${latest.pickupToken || "Not generated"}\nPreparation: ${remainingTime(latest)}\nOpen My Orders to see all your orders.`;
    }

    if (/pickup|token|collect/.test(q)) {
      return isAdmin
        ? "When an order is Ready, open QR Scanner from the sidebar and enter the student's pickup token. The backend verifies the token and updates the order."
        : "Your pickup token is displayed inside My Orders. Show this token at the canteen counter when your order is Ready.";
    }

    if (/payment|upi|qr|cash|cod|money/.test(q)) {
      return "SmartCanteen currently offers Cash on Delivery and a UPI demo option. Important: UPI is only a simulation right now. No real payment is processed and the demo QR is not scannable.";
    }

    if (/menu|food|price|available|snack|meal/.test(q)) {
      return isAdmin
        ? `There are ${foods.length} food items in the menu. Open Manage Food to add, delete or update availability.`
        : `There are currently ${foods.filter(f => f.available && f.stock > 0).length} available food items. Open Menu to browse items, prices and preparation times.`;
    }

    if (/cart|add.*food|place.*order|order.*food|buy/.test(q)) {
      return isAdmin
        ? "You can monitor student orders in Live Orders. Students can add available items to their cart and continue to payment to place an order."
        : "Open Menu, choose your favourite food and press Add to Cart. Then open Cart, check the quantity and total, and select a payment option.";
    }

    if (/timer|preparation|ready|how long|time/.test(q)) {
      return isAdmin
        ? "Open Kitchen. You can set a manual preparation timer or use the automatic timer. Change the order status to Ready when preparation is complete."
        : "Your estimated preparation countdown is shown in My Orders. The timer is controlled by the canteen admin and updates as your order progresses.";
    }

    if (/stock|inventory|low stock/.test(q)) {
      return isAdmin
        ? "Open Inventory to check current stock and low-stock indicators. Use Manage Food to manage menu availability."
        : "Food availability depends on the canteen's current stock. Items with no stock or marked unavailable cannot be added to your cart.";
    }

    if (/sales|analytics|report|revenue/.test(q)) {
      return isAdmin
        ? "Open Analytics to view sales overview, order status distribution, top-selling food and summary for the selected period."
        : "Sales analytics and business reports are available only to the canteen admin.";
    }

    if (/admin|help|contact|support/.test(q)) {
      return "I can answer common SmartCanteen questions here. For account or canteen-specific issues, please contact your canteen administrator or project support team.";
    }

    return "I can help with:\n• Menu and food availability\n• Placing an order\n• Payment options\n• Order status and preparation timer\n• Pickup token\n• Inventory and analytics\n\nTry asking one of these questions.";
  }

  function sendChatMessage(text = chatInput) {
    const question = text.trim();
    if (!question) return;

    const reply = getBotReply(question);
    setChatMessages(old => [
      ...old,
      { from: "user", text: question },
      { from: "bot", text: reply }
    ]);
    setChatInput("");
  }

  const adminLinks = [
    { name: "Dashboard", icon: LayoutDashboard },
    { name: "Live Orders", icon: ShoppingBag },
    { name: "Kitchen", icon: ChefHat },
    { name: "Manage Food", icon: Utensils },
    { name: "Inventory", icon: Package },
    { name: "Analytics", icon: BarChart3 },
    { name: "QR Scanner", icon: QrCode }
  ];

  const studentLinks = [
    { name: "Dashboard", icon: LayoutDashboard },
    { name: "Menu", icon: Utensils },
    { name: "Cart", icon: ShoppingBag },
    { name: "My Orders", icon: Clock }
  ];

  // ANALYTICS COMPONENT
  function AnalyticsSection({ compact = false }) {
    const validSales = analytics.sales.filter(s => Number(s.sales) > 0);
    const validStatuses = analytics.statuses.filter(s => Number(s.value) > 0);
    const hasTopFoods = analytics.topFoods.length > 0;

    return (
      <div className="analytics-section">
        <div className="analytics-heading">
          <div>
            <h3>{compact ? "Business Overview" : "Business Analytics"}</h3>
            <p>Real order and sales data from your canteen database.</p>
          </div>

          <div className="analytics-filter">
            <select
              className="form-select analytics-select"
              value={analyticsRange}
              onChange={e => setAnalyticsRange(e.target.value)}
            >
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="12m">Last 12 Months</option>
            </select>
            <button className="btn btn-outline-secondary" onClick={loadData} title="Refresh analytics">
              <RefreshCw size={16} />
            </button>
          </div>
        </div>

        <div className="stats-grid analytics-stats">
          <Stat title="Total Orders" value={analytics.totalOrders || 0} icon={<ShoppingBag size={22} />} />
          <Stat title="Total Sales" value={money(analytics.totalSales)} icon={<IndianRupee size={22} />} />
          <Stat title="Completed Orders" value={analytics.completedOrders || 0} icon={<CheckCircle size={22} />} />
          <Stat title="Average Order Value" value={money(analytics.averageOrderValue)} icon={<TrendingUp size={22} />} />
        </div>

        {analyticsLoading && (
          <div className="analytics-loading">
            <RefreshCw size={18} className="spin-icon" /> Loading analytics...
          </div>
        )}

        <div className="analytics-grid">
          <div className="chart-panel sales-chart-panel">
            <div className="chart-heading">
              <div><h4>Sales Overview</h4><p>Sales performance over selected period</p></div>
              <span className="chart-icon"><TrendingUp size={20} /></span>
            </div>
            <div className="chart-container">
              {validSales.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={validSales} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} width={55} />
                    <Tooltip formatter={value => [money(value), "Sales"]} />
                    <Bar dataKey="sales" name="Sales" fill="#f97316" radius={[6, 6, 0, 0]} maxBarSize={45} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="empty-chart"><BarChart3 size={35} /><p>No sales data available for this period.</p></div>
              )}
            </div>
          </div>

          <div className="chart-panel">
            <div className="chart-heading">
              <div><h4>Order Status</h4><p>Distribution of order statuses</p></div>
              <span className="chart-icon"><Activity size={20} /></span>
            </div>
            <div className="chart-container pie-container">
              {validStatuses.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={validStatuses}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="45%"
                      innerRadius={55}
                      outerRadius={90}
                      paddingAngle={3}
                    >
                      {validStatuses.map((entry, index) => (
                        <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend verticalAlign="bottom" height={35} wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="empty-chart"><Activity size={35} /><p>No order data available.</p></div>
              )}
            </div>
          </div>

          <div className="chart-panel top-food-panel">
            <div className="chart-heading">
              <div><h4>Top Selling Food Items</h4><p>Best performing food items by quantity</p></div>
              <span className="chart-icon"><Utensils size={20} /></span>
            </div>
            {hasTopFoods ? (
              <div className="top-food-list">
                {analytics.topFoods.map((food, index) => {
                  const maxQty = Math.max(...analytics.topFoods.map(item => Number(item.quantity) || 0), 1);
                  const percentage = ((Number(food.quantity) || 0) / maxQty) * 100;

                  return (
                    <div className="top-food-item" key={`${food.name}-${index}`}>
                      <div className="top-food-number">{index + 1}</div>
                      <div className="top-food-details">
                        <div className="top-food-info">
                          <b>{food.name}</b><span>{food.quantity} sold</span>
                        </div>
                        <div className="food-progress">
                          <div className="food-progress-fill" style={{ width: `${percentage}%` }} />
                        </div>
                      </div>
                      <strong>{money(food.sales)}</strong>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-chart"><Utensils size={35} /><p>No food sales data available.</p></div>
            )}
          </div>

          <div className="chart-panel summary-panel">
            <div className="chart-heading">
              <div><h4>Order Summary</h4><p>Selected period performance</p></div>
              <span className="chart-icon"><Activity size={20} /></span>
            </div>
            <div className="summary-list">
              <div><span>Total Orders</span><b>{analytics.totalOrders || 0}</b></div>
              <div><span>Completed Orders</span><b>{analytics.completedOrders || 0}</b></div>
              <div>
                <span>Rejected Orders</span>
                <b>{analytics.statuses.find(s => s.name === "Rejected")?.value || 0}</b>
              </div>
              <div><span>Total Food Items</span><b>{foods.length}</b></div>
              <div className="summary-total"><span>Total Sales</span><b>{money(analytics.totalSales)}</b></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // LOGIN / REGISTER PAGE
  if (!token || !user) {
    return (
      <div className="auth-page">
        <div className="auth-layout">
          <div className="auth-visual">
            <div className="auth-visual-top">
              <div className="auth-brand-mark">🍔</div>
              <span>SmartCanteen</span>
            </div>

            <div className="auth-visual-content">
              <span className="auth-eyebrow"><Sparkles size={14} /> SMART FOOD EXPERIENCE</span>
              <h1>Good food.<br />No waiting.</h1>
              <p>Order your favourite meals, track preparation and enjoy a smarter canteen experience.</p>
              <div className="auth-food-art">🥗 🍔 🥤</div>
              <div className="auth-feature"><CheckCircle size={17} /> Easy online ordering</div>
              <div className="auth-feature"><CheckCircle size={17} /> Live order updates</div>
              <div className="auth-feature"><CheckCircle size={17} /> Quick pickup experience</div>
            </div>

            <div className="auth-visual-footer">FRESH • FAST • SMART</div>
          </div>

          <form className="auth-card" onSubmit={authenticate}>
            <div className="auth-mobile-logo">🍔</div>
            <span className="auth-form-kicker">{registerMode ? "JOIN SMARTCANTEEN" : "WELCOME TO SMARTCANTEEN"}</span>
            <h2>{registerMode ? "Create your account" : "Welcome back!"}</h2>
            <p className="auth-subtitle">
              {registerMode ? "Enter your details to get started." : "Sign in to continue to your account."}
            </p>

            {registerMode && (
              <div className="auth-field">
                <label>Full Name</label>
                <input
                  className="form-control"
                  placeholder="Enter your full name"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="auth-field">
              <label>Email Address</label>
              <input
                className="form-control"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="auth-field">
              <label>Password</label>
              <div className="password-field">
                <input
                  className="form-control"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  minLength={6}
                  required
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Toggle password visibility">
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {registerMode && <small className="password-hint">Use at least 6 characters.</small>}
            </div>

            {message && <div className="alert alert-info auth-alert">{message}</div>}

            <button className="btn btn-orange auth-submit" disabled={loading}>
              {loading ? "Please wait..." : registerMode ? "Create Account" : "Sign In"}
              {!loading && <ArrowRight size={18} />}
            </button>

            <div className="auth-switch">
              {registerMode ? "Already have an account?" : "New to SmartCanteen?"}
              <button
                type="button"
                onClick={() => {
                  setRegisterMode(!registerMode);
                  setMessage("");
                  setPassword("");
                }}
              >
                {registerMode ? "Sign in" : "Create account"}
              </button>
            </div>

            <div className="auth-secure"><ShieldCheck size={15} /> Your account details are protected.</div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <h2><span className="brand-icon">🍔</span> SmartCanteen</h2>
        <div className="top-actions">
          <span className="user-role">{isAdmin ? "ADMIN" : "STUDENT"}</span>
          <button className="icon-button" onClick={() => setDark(!dark)} title="Toggle theme">
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          <span className="top-user">Hi, {user.name}</span>
          <button className="btn btn-orange" onClick={logout}><LogOut size={16} /> Logout</button>
        </div>
      </header>

      <div className="main-layout">
        <aside className="sidebar">
          <p className="sidebar-label">MAIN MENU</p>
          {(isAdmin ? adminLinks : studentLinks).map(link => {
            const Icon = link.icon;
            return (
              <button
                key={link.name}
                className={`nav-link-custom ${page === link.name ? "active" : ""}`}
                onClick={() => setPage(link.name)}
              >
                <Icon size={19} /> {link.name}
                {link.name === "Cart" && cart.length > 0 && <span className="nav-count">{cart.length}</span>}
              </button>
            );
          })}
          <div className="sidebar-bottom">SMARTCANTEEN • {isAdmin ? "ADMIN" : "STUDENT"}</div>
        </aside>

        <main className="content-area">
          {message && (
            <div className="alert alert-info alert-dismissible app-alert">
              {message}
              <button className="btn-close" onClick={() => setMessage("")} />
            </div>
          )}

          <div className="welcome-banner">
            <div>
              <small>SMARTCANTEEN MANAGEMENT</small>
              <h2>Good Day, {user.name}! 👋</h2>
              <p>{isAdmin ? "Manage your canteen operations from one place." : "Fresh meals, quick orders and easy pickup."}</p>
            </div>
            <div className="welcome-art">🥗</div>
          </div>

          {/* ADMIN DASHBOARD */}
          {page === "Dashboard" && isAdmin && (
            <>
              <div className="stats-grid">
                <Stat title="Total Orders Today" value={report.totalOrders || 0} icon="📦" />
                <Stat title="Total Sales Today" value={money(report.totalSales)} icon="💰" />
                <Stat title="Total Food Items" value={foods.length} icon="🍔" />
                <Stat title="Pending Orders" value={report.pendingOrders || 0} icon="⏳" />
              </div>

              <AnalyticsSection compact />

              <section className="admin-quick-section">
                <div className="admin-section-heading">
                  <div><h3>Quick Management</h3><p>Manage your daily canteen operations quickly.</p></div>
                  <span><Zap size={18} /> Admin tools</span>
                </div>

                <div className="admin-quick-grid">
                  {[
                    { title: "Live Orders", desc: "View and update student orders", icon: ShoppingBag, page: "Live Orders", count: orders.filter(o => !["Completed", "Rejected"].includes(o.status)).length },
                    { title: "Kitchen Control", desc: "Manage preparation and timers", icon: ChefHat, page: "Kitchen", count: orders.filter(o => ["Pending", "Accepted", "Preparing"].includes(o.status)).length },
                    { title: "Manage Menu", desc: "Add food and update availability", icon: Utensils, page: "Manage Food", count: foods.length },
                    { title: "Inventory", desc: "Check stock and low-stock items", icon: Package, page: "Inventory", count: foods.filter(f => Number(f.stock) <= Number(f.lowStockLimit || 5)).length },
                    { title: "Business Analytics", desc: "Review sales and food performance", icon: BarChart3, page: "Analytics", count: null },
                    { title: "Pickup Verification", desc: "Verify ready orders at counter", icon: QrCode, page: "QR Scanner", count: orders.filter(o => o.status === "Ready").length }
                  ].map(item => {
                    const Icon = item.icon;
                    return (
                      <button className="admin-quick-card" key={item.title} onClick={() => setPage(item.page)}>
                        <span className="quick-card-icon"><Icon size={21} /></span>
                        <span className="quick-card-copy"><b>{item.title}</b><small>{item.desc}</small></span>
                        {item.count !== null && <span className="quick-card-count">{item.count}</span>}
                        <ArrowRight className="quick-card-arrow" size={17} />
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="panel">
                <div className="section-title-row">
                  <h3>Recent Orders</h3>
                  <button className="btn btn-outline-secondary" onClick={() => setPage("Live Orders")}>View All</button>
                </div>
                <OrderTable orders={orders.slice(0, 8)} updateStatus={updateStatus} />
              </section>
            </>
          )}

          {/* STUDENT MENU */}
          {(page === "Dashboard" || page === "Menu") && !isAdmin && (
            <>
              <div className="menu-heading">
                <div><h3>Explore Our Menu 🍽️</h3><p>Freshly prepared favourites, just for you.</p></div>
                <span className="menu-count">{filteredFoods.length} items</span>
              </div>

              <div className="search-row">
                <Search size={19} />
                <input placeholder="Search your favourite food..." value={search} onChange={e => setSearch(e.target.value)} />
              </div>

              <div className="category-row">
                {categories.map(c => (
                  <button key={c} className={`category-btn ${category === c ? "selected" : ""}`} onClick={() => setCategory(c)}>{c}</button>
                ))}
              </div>

              <div className="food-grid">
                {filteredFoods.map(food => (
                  <div className="food-card" key={food._id}>
                    <div className="food-image-wrap">
                      <FoodImage food={food} />
                      <span className="food-image-tag">{food.category}</span>
                    </div>
                    <div className="food-card-body">
                      <h5>{food.name}</h5>
                      <div className="food-card-meta">
                        <b>{money(food.price)}</b>
                        <span><Clock size={13} /> {food.preparationMinutes || 10} min</span>
                      </div>
                      <p className="food-stock">{food.stock > 0 ? `${food.stock} available` : "Out of stock"}</p>
                      <button
                        className="btn btn-orange w-100 mt-2"
                        disabled={!food.available || food.stock < 1}
                        onClick={() => addToCart(food)}
                      >
                        {food.available && food.stock > 0 ? "Add to Cart +" : "Unavailable"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {!filteredFoods.length && (
                <div className="empty-state"><Utensils size={35} /><h4>No food items found</h4><p>Admin can add food items from Manage Food.</p></div>
              )}
            </>
          )}

          {/* CART */}
          {page === "Cart" && !isAdmin && (
            <section className="panel">
              <h3>My Cart 🛒</h3>
              {!cart.length && <div className="empty-state"><ShoppingBag size={35} /><p>Your cart is empty.</p></div>}

              {cart.map(item => (
                <div className="cart-row" key={item._id}>
                  <div className="cart-product">
                    <FoodImage food={item} />
                    <div><b>{item.name}</b><p>{money(item.price)} each</p></div>
                  </div>
                  <div className="quantity-control">
                    <button onClick={() => changeQty(item._id, -1)}><Minus size={15} /></button>
                    {item.qty}
                    <button disabled={item.qty >= item.stock} onClick={() => changeQty(item._id, 1)}><Plus size={15} /></button>
                  </div>
                  <b>{money(item.price * item.qty)}</b>
                </div>
              ))}

              <div className="cart-total"><span>Grand Total</span><strong>{money(total)}</strong></div>
              <button className="btn btn-orange w-100 mt-3" disabled={!cart.length} onClick={() => setPaymentOpen(true)}>
                Continue to Payment <CreditCard size={17} />
              </button>
            </section>
          )}

          {/* STUDENT ORDERS */}
          {page === "My Orders" && !isAdmin && (
            <section className="panel">
              <div className="section-title-row">
                <h3>My Orders</h3>
                <button className="btn btn-outline-secondary" onClick={loadData}><RefreshCw size={16} /> Refresh</button>
              </div>

              {orders.map(order => (
                <div className="order-card" key={order._id}>
                  <div className="order-head">
                    <b>Order #{order._id.slice(-7).toUpperCase()}</b>
                    <span className="status-pill">{order.status}</span>
                  </div>
                  <p>{order.items.map(i => `${i.name} × ${i.qty}`).join(", ")}</p>
                  <div className="order-info">
                    <b>{money(order.total)}</b>
                    <span>Pickup Token: <b>{order.pickupToken}</b></span>
                  </div>
                  <div className="timer-display">
                    <Timer size={19} />
                    <div><small>Estimated preparation countdown</small><strong>{remainingTime(order)}</strong></div>
                  </div>
                  <small className="payment-label">
                    Payment: {order.paymentMethod === "UPI_DEMO" ? "Demo UPI (simulated)" : "Cash on Delivery"}
                  </small>
                </div>
              ))}

              {!orders.length && <div className="empty-state"><ShoppingBag size={35} /><p>No orders yet.</p></div>}
            </section>
          )}

          {/* LIVE ORDERS */}
          {page === "Live Orders" && isAdmin && (
            <section className="panel">
              <div className="section-title-row">
                <h3>Live Orders</h3>
                <button className="btn btn-outline-secondary" onClick={loadData}><RefreshCw size={16} /> Refresh</button>
              </div>
              <OrderTable orders={orders} updateStatus={updateStatus} />
            </section>
          )}

          {/* KITCHEN */}
          {page === "Kitchen" && isAdmin && (
            <section className="panel">
              <h3>👨‍🍳 Kitchen Dashboard</h3>
              <div className="stats-grid">
                {["Pending", "Accepted", "Preparing", "Ready"].map(s => (
                  <Stat key={s} title={s} value={orders.filter(o => o.status === s).length} icon="🍳" />
                ))}
              </div>

              {orders.filter(o => ["Pending", "Accepted", "Preparing", "Ready"].includes(o.status)).map(order => (
                <div className="kitchen-card" key={order._id}>
                  <div className="order-head">
                    <b>#{order._id.slice(-7).toUpperCase()} – {order.studentName}</b>
                    <span className="status-pill">{order.status}</span>
                  </div>
                  <p>{order.items.map(i => `${i.name} × ${i.qty}`).join(", ")}</p>
                  <div className="timer-display">
                    <Timer size={20} />
                    <div><small>Live countdown</small><strong>{remainingTime(order)}</strong></div>
                  </div>

                  <div className="kitchen-controls">
                    <label>Manual timer (minutes)</label>
                    <input
                      type="number" min="1" max="240" className="form-control"
                      placeholder="e.g. 15"
                      value={manualMinutes[order._id] ?? order.preparationMinutes ?? ""}
                      onChange={e => setManualMinutes({ ...manualMinutes, [order._id]: e.target.value })}
                    />
                    <button
                      className="btn btn-orange"
                      onClick={() => updateStatus(
                        order._id, "Preparing",
                        manualMinutes[order._id] || order.preparationMinutes || 10,
                        "MANUAL"
                      )}
                    >
                      Start / Update Timer
                    </button>
                  </div>

                  <div className="kitchen-actions">
                    <button
                      className="btn btn-outline-secondary"
                      onClick={() => updateStatus(order._id, "Preparing", order.preparationMinutes || 10, "AUTO")}
                    >
                      Use Automatic Timer
                    </button>
                    <select className="form-select" value={order.status} onChange={e => updateStatus(order._id, e.target.value)}>
                      {["Pending", "Accepted", "Preparing", "Ready", "Completed", "Rejected"].map(s => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                  <small className="timer-mode-label">Timer mode: {order.preparationMode || "AUTO"}</small>
                </div>
              ))}
            </section>
          )}

          {/* MANAGE FOOD */}
          {page === "Manage Food" && isAdmin && (
            <section className="panel">
              <div className="section-title-row">
                <h3>Manage Food 🍔</h3>
                <button className="btn btn-orange" onClick={addAllFoods} disabled={seeding}>
                  {seeding ? "Adding foods..." : "✨ Add All 12 Sample Foods"}
                </button>
              </div>
              <p className="form-help">Add all sample menu items automatically, or add your own food below.</p>

              <form className="food-form" onSubmit={addFood}>
                <input className="form-control" placeholder="Food name" value={foodForm.name} onChange={e => setFoodForm({ ...foodForm, name: e.target.value })} required />
                <select className="form-select" value={foodForm.category} onChange={e => setFoodForm({ ...foodForm, category: e.target.value })}>
                  {["Snacks", "FastFood", "Meals", "Beverages", "Desserts"].map(c => <option key={c}>{c}</option>)}
                </select>
                <input className="form-control" type="number" min="1" placeholder="Price" value={foodForm.price} onChange={e => setFoodForm({ ...foodForm, price: e.target.value })} required />
                <input className="form-control" placeholder="Image URL (optional)" value={foodForm.image} onChange={e => setFoodForm({ ...foodForm, image: e.target.value })} />
                <input className="form-control" type="number" min="0" placeholder="Stock" value={foodForm.stock} onChange={e => setFoodForm({ ...foodForm, stock: e.target.value })} />
                <input className="form-control" type="number" min="1" max="240" placeholder="Preparation minutes" value={foodForm.preparationMinutes} onChange={e => setFoodForm({ ...foodForm, preparationMinutes: e.target.value })} />
                <button className="btn btn-orange"><Plus size={17} /> Add Food</button>
              </form>

              {foods.map(food => (
                <div className="cart-row" key={food._id}>
                  <div className="cart-product">
                    <FoodImage food={food} />
                    <div><b>{food.name}</b><p>{food.category} • {money(food.price)} • Stock: {food.stock}</p></div>
                  </div>
                  <button className="btn btn-outline-secondary btn-sm" onClick={() => toggleAvailability(food)}>
                    {food.available ? "Available" : "Unavailable"}
                  </button>
                  <button className="btn btn-outline-danger btn-sm" onClick={() => deleteFood(food._id)}><Trash2 size={15} /></button>
                </div>
              ))}
            </section>
          )}

          {/* INVENTORY */}
          {page === "Inventory" && isAdmin && (
            <section className="panel">
              <h3>Inventory Management</h3>
              {foods.map(food => (
                <div className="inventory-row" key={food._id}>
                  <b>{food.name}</b>
                  <span>Stock: {food.stock}</span>
                  <span className={food.stock <= food.lowStockLimit ? "text-danger" : "text-success"}>
                    {food.stock <= food.lowStockLimit ? "Low Stock" : "In Stock"}
                  </span>
                </div>
              ))}
            </section>
          )}

          {/* ANALYTICS */}
          {page === "Analytics" && isAdmin && (
            <section className="panel analytics-main-panel"><AnalyticsSection /></section>
          )}

          {/* PICKUP VERIFICATION */}
          {page === "QR Scanner" && isAdmin && (
            <section className="panel">
              <h3><QrCode size={25} /> Pickup QR / Token Verification</h3>
              <p>Enter the pickup token shown in the student's order.</p>

              <div className="scanner-card">
                <div className="scanner-top">
                  <span><Camera size={18} /> PICKUP VERIFICATION</span>
                  <span className="scanner-live">● READY</span>
                </div>
                <div className="scanner-frame"><QrCode size={125} strokeWidth={1.5} /><div className="scanner-line" /></div>
                <h4>Verify Pickup Token</h4>
                <p className="scanner-description">Only orders with Ready status can be verified.</p>
                <input className="form-control" placeholder="Enter pickup token" value={scanToken} onChange={e => { setScanToken(e.target.value.toUpperCase()); setScanResult(""); }} />
                <button className="btn btn-orange w-100 mt-3" onClick={verifyDemoPickup}><CheckCircle size={18} /> Verify Pickup</button>

                {scanResult && (
                  <div className={`alert mt-3 ${scanResult.startsWith("success:") ? "alert-success" : "alert-warning"}`}>
                    {scanResult.startsWith("success:") ? (
                      <><CheckCircle size={25} /><h5>Pickup Verified!</h5><p>{scanResult.replace("success:", "")}</p></>
                    ) : scanResult}
                  </div>
                )}

                <button className="btn btn-outline-secondary w-100 mt-2" onClick={() => { setScanToken(""); setScanResult(""); }}>Reset</button>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* PAYMENT MODAL */}
      {paymentOpen && (
        <div className="modal-backdrop-custom">
          <div className="payment-modal">
            <button className="modal-close" onClick={() => setPaymentOpen(false)}><X /></button>
            <div className="payment-icon"><CreditCard size={27} /></div>
            <h3>Choose Payment Method</h3>
            <p className="payment-total">Order Total: <strong>{money(total)}</strong></p>

            <button className={`payment-choice ${paymentMode === "UPI_DEMO" ? "chosen" : ""}`} onClick={() => setPaymentMode("UPI_DEMO")}>
              <QrCode />
              <span><b>UPI QR Payment</b><small>Demo payment simulation</small></span>
              <input type="radio" checked={paymentMode === "UPI_DEMO"} readOnly />
            </button>

            <button className={`payment-choice ${paymentMode === "COD" ? "chosen" : ""}`} onClick={() => setPaymentMode("COD")}>
              <ShoppingBag />
              <span><b>Cash on Delivery</b><small>Pay at the canteen counter</small></span>
              <input type="radio" checked={paymentMode === "COD"} readOnly />
            </button>

            {paymentMode === "UPI_DEMO" && (
              <div className="demo-qr-area">
                <span className="demo-label">DEMO ONLY</span>
                <div className="demo-qr"><QrCode size={145} strokeWidth={2.4} /></div>
                <b>SmartCanteen Demo Payment</b>
                <small>This is a visual demo, not a scannable payment QR.</small>
              </div>
            )}

            <button className="btn btn-orange w-100 mt-3" disabled={loading} onClick={() => placeOrder(paymentMode)}>
              {loading ? "Processing..." : paymentMode === "UPI_DEMO" ? "Confirm Demo Payment" : "Place COD Order"}
            </button>
            {paymentMode === "UPI_DEMO" && <p className="demo-warning">Demo only • No money will be deducted</p>}
          </div>
        </div>
      )}

      {/* FLOATING FAQ CHATBOT */}
      <div className="help-chat-widget">
        {chatOpen && (
          <div className="help-chat-window">
            <div className="help-chat-header">
              <div className="chat-bot-avatar"><Bot size={22} /></div>
              <div className="chat-header-copy">
                <b>SmartCanteen Help</b>
                <small><span className="chat-online-dot" /> FAQ Assistant • Online</small>
              </div>
              <button onClick={() => setChatOpen(false)} aria-label="Close chat"><X size={20} /></button>
            </div>

            <div className="help-chat-body">
              {chatMessages.map((item, index) => (
                <div className={`chat-message ${item.from}`} key={index}>
                  {item.from === "bot" && <span className="chat-message-avatar"><Bot size={15} /></span>}
                  <div className="chat-bubble">{item.text}</div>
                </div>
              ))}

              <div className="chat-suggestions">
                {["How can I place an order?", "Payment options", "Track my order", "Pickup token"].map(q => (
                  <button key={q} onClick={() => sendChatMessage(q)}>{q}</button>
                ))}
              </div>
            </div>

            <form className="help-chat-input" onSubmit={e => { e.preventDefault(); sendChatMessage(); }}>
              <input
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                placeholder="Ask me anything..."
              />
              <button type="submit" disabled={!chatInput.trim()} aria-label="Send message"><Send size={18} /></button>
            </form>
          </div>
        )}

        <button className={`help-chat-toggle ${chatOpen ? "chat-open" : ""}`} onClick={() => setChatOpen(!chatOpen)}>
          {chatOpen ? <X size={23} /> : <MessageCircle size={23} />}
          {!chatOpen && <span>Help</span>}
        </button>
      </div>
    </div>
  );
}

function Stat({ title, value, icon }) {
  return (
    <div className="stat-card">
      <div className="stat-icon">{typeof icon === "string" ? icon : icon}</div>
      <div><small>{title}</small><h3>{value}</h3></div>
    </div>
  );
}

function OrderTable({ orders, updateStatus }) {
  return (
    <div className="table-responsive">
      <table className="table align-middle">
        <thead>
          <tr><th>Order ID</th><th>Student</th><th>Food Items</th><th>Amount</th><th>Status</th></tr>
        </thead>
        <tbody>
          {orders.map(order => (
            <tr key={order._id}>
              <td>#{order._id.slice(-7).toUpperCase()}</td>
              <td>{order.studentName || order.user?.name || "Student"}</td>
              <td>{order.items.map(i => `${i.name} × ${i.qty}`).join(", ")}</td>
              <td>{money(order.total)}</td>
              <td>
                <select className="form-select" value={order.status} onChange={e => updateStatus(order._id, e.target.value)}>
                  {["Pending", "Accepted", "Preparing", "Ready", "Completed", "Rejected"].map(s => <option key={s}>{s}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!orders.length && <p className="empty-table">No orders available.</p>}
    </div>
  );
}

export default App;