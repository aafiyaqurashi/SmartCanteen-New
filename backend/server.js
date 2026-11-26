
const express = require("express");
const http = require("http");
const mongoose = require("mongoose");
const cors = require("cors");
const dotenv = require("dotenv");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { Server } = require("socket.io");

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || "smart_canteen_dev_secret";

// ================= MODELS =================

const User = mongoose.model("User", new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, unique: true, required: true },
  password: { type: String, required: true },
  role: {
    type: String,
    enum: ["student", "admin"],
    default: "student"
  }
}, { timestamps: true }));

const Food = mongoose.model("Food", new mongoose.Schema({
  name: { type: String, required: true },
  category: String,
  price: { type: Number, required: true },
  image: String,
  available: { type: Boolean, default: true },
  stock: { type: Number, default: 50 },
  lowStockLimit: { type: Number, default: 5 },
  preparationMinutes: { type: Number, default: 10 }
}, { timestamps: true }));

const Order = mongoose.model("Order", new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User"
  },
  studentName: String,

  items: [{
    foodId: mongoose.Schema.Types.ObjectId,
    name: String,
    price: Number,
    qty: Number,
    preparationMinutes: Number
  }],

  total: Number,

  status: {
    type: String,
    enum: [
      "Pending",
      "Accepted",
      "Preparing",
      "Ready",
      "Completed",
      "Rejected"
    ],
    default: "Pending"
  },

  paymentMethod: {
    type: String,
    default: "COD"
  },

  paymentStatus: {
    type: String,
    default: "Pending"
  },

  preparationMode: {
    type: String,
    default: "AUTO"
  },

  preparationMinutes: {
    type: Number,
    default: 10
  },

  preparationStartedAt: Date,
  estimatedReadyAt: Date,
  pickupToken: String

}, { timestamps: true }));

// ================= PICKUP TOKEN GENERATOR =================

async function generatePickupToken() {
  let pickupToken;
  let exists = true;

  while (exists) {
    pickupToken = crypto.randomBytes(4).toString("hex").toUpperCase();

    exists = await Order.exists({ pickupToken });
  }

  return pickupToken;
}

// ================= AUTH =================

function auth(req, res, next) {
  const token = req.headers.authorization?.split(" ")[1];

  if (!token) {
    return res.status(401).json({
      message: "Login required"
    });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({
      message: "Invalid token"
    });
  }
}

function adminOnly(req, res, next) {
  if (req.user.role !== "admin") {
    return res.status(403).json({
      message: "Admin access required"
    });
  }

  next();
}

// ================= SOCKET =================

io.use((socket, next) => {
  try {
    socket.user = jwt.verify(
      socket.handshake.auth.token,
      JWT_SECRET
    );

    next();
  } catch {
    next(new Error("Authentication failed"));
  }
});

io.on("connection", socket => {
  if (socket.user.role === "admin") {
    socket.join("admins");
  } else {
    socket.join(String(socket.user.id));
  }
});

// ================= BASIC =================

app.get("/", (req, res) => {
  res.json({
    message: "Smart Canteen API running"
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "OK",
    database: mongoose.connection.readyState
  });
});

// ================= REGISTER =================

app.post("/api/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password || password.length < 6) {
      return res.status(400).json({
        message: "Enter name, email and password (minimum 6 characters)"
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const exists = await User.findOne({
      email: normalizedEmail
    });

    if (exists) {
      return res.status(409).json({
        message: "Email already registered"
      });
    }

    await User.create({
      name,
      email: normalizedEmail,
      password: await bcrypt.hash(password, 10)
    });

    res.status(201).json({
      message: "Registration successful"
    });

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= LOGIN =================

app.post("/api/login", async (req, res) => {
  try {
    const user = await User.findOne({
      email: req.body.email?.toLowerCase().trim()
    });

    if (
      !user ||
      !(await bcrypt.compare(req.body.password, user.password))
    ) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    const token = jwt.sign({
      id: user._id,
      name: user.name,
      role: user.role
    }, JWT_SECRET, {
      expiresIn: "7d"
    });

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= CURRENT USER =================

app.get("/api/me", auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password");

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    res.json(user);

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= FOOD MENU =================

app.get("/api/foods", async (req, res) => {
  try {
    const foods = await Food.find().sort({
      createdAt: -1
    });

    res.json(foods);

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= ADD SAMPLE FOODS =================

app.post("/api/foods/seed", auth, adminOnly, async (req, res) => {
  try {
    const sampleFoods = [
      {
        name: "Veg Burger",
        category: "FastFood",
        price: 60,
        image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=700",
        stock: 20,
        preparationMinutes: 10
      },
      {
        name: "Cheese Pizza",
        category: "FastFood",
        price: 100,
        image: "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=700",
        stock: 15,
        preparationMinutes: 15
      },
      {
        name: "Veg Sandwich",
        category: "Snacks",
        price: 50,
        image: "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=700",
        stock: 20,
        preparationMinutes: 8
      },
      {
        name: "French Fries",
        category: "Snacks",
        price: 50,
        image: "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=700",
        stock: 25,
        preparationMinutes: 7
      },
      {
        name: "White Sauce Pasta",
        category: "FastFood",
        price: 90,
        image: "https://images.unsplash.com/photo-1473093295043-cdd812d0e601?w=700",
        stock: 12,
        preparationMinutes: 15
      },
      {
        name: "Veg Noodles",
        category: "FastFood",
        price: 70,
        image: "https://images.unsplash.com/photo-1585032226651-759b368d7246?w=700",
        stock: 15,
        preparationMinutes: 12
      },
      {
        name: "Samosa",
        category: "Snacks",
        price: 20,
        image: "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=700",
        stock: 30,
        preparationMinutes: 5
      },
      {
        name: "Veg Fried Rice",
        category: "Meals",
        price: 80,
        image: "https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=700",
        stock: 15,
        preparationMinutes: 12
      },
      {
        name: "Masala Dosa",
        category: "Meals",
        price: 70,
        image: "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=700",
        stock: 12,
        preparationMinutes: 15
      },
      {
        name: "Chocolate Brownie",
        category: "Desserts",
        price: 50,
        image: "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=700",
        stock: 10,
        preparationMinutes: 8
      },
      {
        name: "Cold Coffee",
        category: "Beverages",
        price: 60,
        image: "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=700",
        stock: 20,
        preparationMinutes: 5
      },
      {
        name: "Mango Shake",
        category: "Beverages",
        price: 70,
        image: "https://images.unsplash.com/photo-1570696516188-ade861b84a49?w=700",
        stock: 15,
        preparationMinutes: 5
      }
    ];

    let added = 0;
    let skipped = 0;

    for (const item of sampleFoods) {
      const exists = await Food.findOne({
        name: {
          $regex: `^${item.name}$`,
          $options: "i"
        }
      });

      if (exists) {
        skipped++;
        continue;
      }

      await Food.create({
        ...item,
        available: true,
        lowStockLimit: 5
      });

      added++;
    }

    const foods = await Food.find().sort({
      createdAt: -1
    });

    io.emit("food-updated");

    res.json({
      message: `${added} food items added. ${skipped} already existed.`,
      added,
      skipped,
      total: foods.length
    });

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= ADD ONE FOOD =================

app.post("/api/foods", auth, adminOnly, async (req, res) => {
  try {
    const food = await Food.create(req.body);

    io.emit("food-updated", food);

    res.status(201).json(food);

  } catch (error) {
    res.status(400).json({
      message: error.message
    });
  }
});

// ================= EDIT FOOD =================

app.put("/api/foods/:id", auth, adminOnly, async (req, res) => {
  try {
    const food = await Food.findByIdAndUpdate(
      req.params.id,
      req.body,
      {
        new: true,
        runValidators: true
      }
    );

    if (!food) {
      return res.status(404).json({
        message: "Food not found"
      });
    }

    io.emit("food-updated", food);

    res.json(food);

  } catch (error) {
    res.status(400).json({
      message: error.message
    });
  }
});

// ================= DELETE FOOD =================

app.delete("/api/foods/:id", auth, adminOnly, async (req, res) => {
  try {
    const food = await Food.findByIdAndDelete(req.params.id);

    if (!food) {
      return res.status(404).json({
        message: "Food not found"
      });
    }

    io.emit("food-updated", {
      id: req.params.id,
      deleted: true
    });

    res.json({
      message: "Food deleted"
    });

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= LOW STOCK =================

app.get("/api/foods/low-stock", auth, adminOnly, async (req, res) => {
  try {
    const foods = await Food.find({
      $expr: {
        $lte: ["$stock", "$lowStockLimit"]
      }
    });

    res.json(foods);

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= CREATE ORDER =================

app.post("/api/orders", auth, async (req, res) => {
  try {
    const {
      items,
      paymentMethod = "COD"
    } = req.body;

    if (!Array.isArray(items) || !items.length) {
      return res.status(400).json({
        message: "Cart is empty"
      });
    }

    const orderItems = [];
    let total = 0;

    for (const item of items) {
      const food = await Food.findById(item.foodId);
      const qty = Number(item.qty);

      if (!food || !food.available) {
        return res.status(400).json({
          message: "Food unavailable"
        });
      }

      if (!Number.isInteger(qty) || qty < 1 || food.stock < qty) {
        return res.status(400).json({
          message: `Insufficient stock for ${food.name}`
        });
      }

      orderItems.push({
        foodId: food._id,
        name: food.name,
        price: food.price,
        qty,
        preparationMinutes: food.preparationMinutes
      });

      total += food.price * qty;
    }

    // Reserve stock
    const updatedFoods = [];

    for (const item of orderItems) {
      const updated = await Food.findOneAndUpdate(
        {
          _id: item.foodId,
          stock: { $gte: item.qty }
        },
        {
          $inc: { stock: -item.qty }
        },
        {
          new: true
        }
      );

      if (!updated) {
        // Restore stock already reserved for this order
        for (const reservedFood of updatedFoods) {
          await Food.findByIdAndUpdate(reservedFood.foodId, {
            $inc: { stock: reservedFood.qty }
          });
        }

        return res.status(400).json({
          message: `Stock changed for ${item.name}. Please refresh your cart.`
        });
      }

      updatedFoods.push(item);
    }

    const maxTime = Math.max(
      ...orderItems.map(item => item.preparationMinutes || 10)
    );

    // Generate unique pickup token
    const pickupToken = await generatePickupToken();

    const order = await Order.create({
      user: req.user.id,
      studentName: req.user.name,
      items: orderItems,
      total,
      paymentMethod,
      paymentStatus: paymentMethod === "COD" ? "Pending" : "Unverified",
      preparationMode: "AUTO",
      preparationMinutes: maxTime,
      pickupToken
    });

    io.to("admins").emit("new-order", order);
    io.to("admins").emit("order-update", order);

    res.status(201).json(order);

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= STUDENT ORDERS =================

app.get("/api/orders/my", auth, async (req, res) => {
  try {
    const orders = await Order.find({
      user: req.user.id
    }).sort({
      createdAt: -1
    });

    res.json(orders);

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= ADMIN ORDERS =================

app.get("/api/orders", auth, adminOnly, async (req, res) => {
  try {
    const orders = await Order.find()
      .populate("user", "name email")
      .sort({ createdAt: -1 });

    res.json(orders);

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= UPDATE ORDER / PREPARATION TIMER =================

app.put("/api/orders/:id", auth, adminOnly, async (req, res) => {
  try {
    const {
      status,
      preparationMode,
      preparationMinutes
    } = req.body;

    const allowed = [
      "Pending",
      "Accepted",
      "Preparing",
      "Ready",
      "Completed",
      "Rejected"
    ];

    if (status && !allowed.includes(status)) {
      return res.status(400).json({
        message: "Invalid order status"
      });
    }

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        message: "Order not found"
      });
    }

    if (preparationMode) {
      if (!["AUTO", "MANUAL"].includes(preparationMode)) {
        return res.status(400).json({
          message: "Invalid timer mode"
        });
      }

      order.preparationMode = preparationMode;
    }

    if (preparationMinutes !== undefined) {
      const minutes = Number(preparationMinutes);

      if (
        !Number.isFinite(minutes) ||
        minutes < 1 ||
        minutes > 240
      ) {
        return res.status(400).json({
          message: "Timer must be 1–240 minutes"
        });
      }

      order.preparationMinutes = minutes;
    }

    if (status) {
      order.status = status;
    }

    if (status === "Preparing") {
      const minutes = order.preparationMinutes || 10;

      order.preparationStartedAt = new Date();

      order.estimatedReadyAt = new Date(
        Date.now() + minutes * 60000
      );
    }

    if (
      status === "Ready" ||
      status === "Rejected" ||
      status === "Completed"
    ) {
      order.estimatedReadyAt = null;
    }

    await order.save();

    io.to(String(order.user)).emit("order-update", order);
    io.to("admins").emit("order-update", order);

    res.json(order);

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= CANCEL ORDER =================

app.patch("/api/orders/:id/cancel", auth, async (req, res) => {
  try {
    const order = await Order.findOne({
      _id: req.params.id,
      user: req.user.id
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found"
      });
    }

    if (!["Pending", "Accepted"].includes(order.status)) {
      return res.status(400).json({
        message: "Order can no longer be cancelled"
      });
    }

    order.status = "Rejected";
    order.estimatedReadyAt = null;

    await order.save();

    for (const item of order.items) {
      await Food.findByIdAndUpdate(item.foodId, {
        $inc: { stock: item.qty }
      });
    }

    io.to("admins").emit("order-update", order);
    io.to(String(order.user)).emit("order-update", order);

    res.json(order);

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= DELETE ORDER =================

app.delete("/api/orders/:id", auth, adminOnly, async (req, res) => {
  try {
    const order = await Order.findByIdAndDelete(req.params.id);

    if (!order) {
      return res.status(404).json({
        message: "Order not found"
      });
    }

    res.json({
      message: "Order deleted"
    });

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= PICKUP TOKEN VERIFICATION =================

app.post("/api/orders/verify-pickup", auth, adminOnly, async (req, res) => {
  try {
    const pickupToken = String(
      req.body.pickupToken || ""
    ).trim().toUpperCase();

    if (!pickupToken) {
      return res.status(400).json({
        message: "Please enter pickup token"
      });
    }

    // Atomic update: only a Ready order can be completed
    const order = await Order.findOneAndUpdate(
      {
        pickupToken,
        status: "Ready"
      },
      {
        $set: {
          status: "Completed",
          estimatedReadyAt: null
        }
      },
      {
        new: true
      }
    );

    if (!order) {
      const existingOrder = await Order.findOne({
        pickupToken
      });

      if (!existingOrder) {
        return res.status(404).json({
          message: "Invalid pickup token. Please check the token."
        });
      }

      if (existingOrder.status === "Completed") {
        return res.status(409).json({
          message: "This pickup token has already been used."
        });
      }

      return res.status(400).json({
        message: `Order is ${existingOrder.status}. Pickup is allowed only when order is Ready.`
      });
    }

    io.to(String(order.user)).emit("order-update", order);
    io.to("admins").emit("order-update", order);

    res.json({
      message: "Pickup verified successfully. Order marked Completed.",
      order
    });

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= DAILY REPORT =================

app.get("/api/reports", auth, adminOnly, async (req, res) => {
  try {
    const start = new Date();
    start.setHours(0, 0, 0, 0);

    const orders = await Order.find({
      createdAt: { $gte: start },
      status: { $ne: "Rejected" }
    });

    res.json({
      totalOrders: orders.length,

      totalSales: orders.reduce(
        (sum, order) => sum + (order.total || 0),
        0
      ),

      pendingOrders: await Order.countDocuments({
        status: "Pending"
      }),

      totalFoodItems: await Food.countDocuments()
    });

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// ================= ADVANCED ANALYTICS =================

app.get("/api/reports/analytics", auth, adminOnly, async (req, res) => {
  try {
    const range = req.query.range || "7d";

    if (!["7d", "30d", "12m"].includes(range)) {
      return res.status(400).json({
        message: "Invalid analytics range"
      });
    }

    const now = new Date();
    const start = new Date(now);

    if (range === "7d") {
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - 6);
    }

    if (range === "30d") {
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - 29);
    }

    if (range === "12m") {
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
      start.setMonth(start.getMonth() - 11);
    }

    const orders = await Order.find({
      createdAt: {
        $gte: start,
        $lte: now
      }
    }).sort({
      createdAt: 1
    });

    // Rejected orders are not counted as sales
    const validOrders = orders.filter(
      order => order.status !== "Rejected"
    );

    const totalOrders = validOrders.length;

    const completedOrders = validOrders.filter(
      order => order.status === "Completed"
    ).length;

    const totalSales = validOrders.reduce(
      (sum, order) => sum + (Number(order.total) || 0),
      0
    );

    const averageOrderValue = totalOrders
      ? totalSales / totalOrders
      : 0;

    // Create chart date buckets
    const salesMap = new Map();

    if (range === "12m") {
      const cursor = new Date(start);
      cursor.setDate(1);

      while (cursor <= now) {
        const key = `${cursor.getFullYear()}-${String(
          cursor.getMonth() + 1
        ).padStart(2, "0")}`;

        const label = cursor.toLocaleDateString("en-IN", {
          month: "short",
          year: "2-digit"
        });

        salesMap.set(key, {
          date: key,
          label,
          sales: 0,
          orders: 0
        });

        cursor.setMonth(cursor.getMonth() + 1);
      }

      for (const order of validOrders) {
        const date = new Date(order.createdAt);

        const key = `${date.getFullYear()}-${String(
          date.getMonth() + 1
        ).padStart(2, "0")}`;

        const bucket = salesMap.get(key);

        if (bucket) {
          bucket.sales += Number(order.total) || 0;
          bucket.orders += 1;
        }
      }

    } else {
      const cursor = new Date(start);
      cursor.setHours(0, 0, 0, 0);

      while (cursor <= now) {
        const key = cursor.toISOString().slice(0, 10);

        const label = cursor.toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short"
        });

        salesMap.set(key, {
          date: key,
          label,
          sales: 0,
          orders: 0
        });

        cursor.setDate(cursor.getDate() + 1);
      }

      for (const order of validOrders) {
        const date = new Date(order.createdAt);
        const key = date.toISOString().slice(0, 10);

        const bucket = salesMap.get(key);

        if (bucket) {
          bucket.sales += Number(order.total) || 0;
          bucket.orders += 1;
        }
      }
    }

    const sales = Array.from(salesMap.values());

    // Order status distribution
    const statusNames = [
      "Pending",
      "Accepted",
      "Preparing",
      "Ready",
      "Completed",
      "Rejected"
    ];

    const statuses = statusNames.map(status => ({
      name: status,
      value: orders.filter(
        order => order.status === status
      ).length
    }));

    // Top selling food items
    const foodMap = new Map();

    for (const order of validOrders) {
      for (const item of order.items) {
        const name = item.name || "Unknown Food";

        const existing = foodMap.get(name) || {
          name,
          quantity: 0,
          sales: 0
        };

        existing.quantity += Number(item.qty) || 0;

        existing.sales +=
          (Number(item.price) || 0) *
          (Number(item.qty) || 0);

        foodMap.set(name, existing);
      }
    }

    const topFoods = Array.from(foodMap.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    res.json({
      range,

      totalOrders,
      completedOrders,
      totalSales: Math.round(totalSales * 100) / 100,

      averageOrderValue:
        Math.round(averageOrderValue * 100) / 100,

      sales,
      statuses,
      topFoods
    });

  } catch (error) {
    console.error("Analytics error:", error);

    res.status(500).json({
      message: error.message
    });
  }
});

// ================= START SERVER =================

mongoose.connect(process.env.MONGO_URI)

  .then(async () => {
    console.log("MongoDB connected successfully");

    // Create or update admin account
    const adminEmail = (
      process.env.ADMIN_EMAIL ||
      "admin@smartcanteen.com"
    ).toLowerCase();

    const adminPassword = process.env.ADMIN_PASSWORD;

    if (!adminPassword) {
      throw new Error(
        "ADMIN_PASSWORD missing in backend .env"
      );
    }

    let admin = await User.findOne({
      email: adminEmail
    });

    const hashedPassword = await bcrypt.hash(
      adminPassword,
      10
    );

    if (admin) {
      admin.name = "Admin";
      admin.password = hashedPassword;
      admin.role = "admin";

      await admin.save();

      console.log("Admin account updated");

    } else {
      await User.create({
        name: "Admin",
        email: adminEmail,
        password: hashedPassword,
        role: "admin"
      });

      console.log("Admin account created");
    }

    // ================= OLD ORDERS TOKEN MIGRATION =================

    const oldOrdersWithoutToken = await Order.find({
      $or: [
        { pickupToken: { $exists: false } },
        { pickupToken: null },
        { pickupToken: "" }
      ]
    });

    for (const oldOrder of oldOrdersWithoutToken) {
      oldOrder.pickupToken = await generatePickupToken();
      await oldOrder.save();
    }

    console.log(
      `${oldOrdersWithoutToken.length} old orders checked for pickup tokens`
    );

    // ================= AUTOMATIC PREPARATION TIMER =================

    setInterval(async () => {
      try {
        const expiredOrders = await Order.find({
          status: "Preparing",
          estimatedReadyAt: {
            $ne: null,
            $lte: new Date()
          }
        });

        for (const order of expiredOrders) {
          order.status = "Ready";
          order.estimatedReadyAt = null;

          await order.save();

          io.to(String(order.user)).emit(
            "order-update",
            order
          );

          io.to("admins").emit(
            "order-update",
            order
          );
        }

      } catch (error) {
        console.error(
          "Automatic timer error:",
          error.message
        );
      }

    }, 10000);

    // ================= START LISTENING =================

    server.listen(PORT, () => {
      console.log(
        `Smart Canteen API running on port ${PORT}`
      );
    });

  })

  .catch(error => {
    console.error(
      "MongoDB connection failed:",
      error.message
    );
  });
