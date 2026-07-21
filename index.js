const express = require('express');
const path = require('path');
const session = require('express-session');
const flash = require('connect-flash');
require('dotenv').config();

const authRoutes = require('./src/routes/auth.routes');
const dashboardRoutes = require('./src/routes/dashboard.routes');
const profileRoutes = require('./src/routes/profile.routes');
const configRoutes = require('./src/routes/config.routes');
const catalogueRoutes = require('./src/routes/catalogue.routes');
const clientRoutes = require('./src/routes/client.routes');
const stockRoutes = require('./src/routes/stock.routes');
const depenseRoutes = require('./src/routes/depense.routes');
const documentRoutes = require('./src/routes/document.routes');

const app = express();

// View Engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'src/views'));

// Middlewares
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Session & Flash
app.use(session({
    secret: process.env.SESSION_SECRET || 'secret',
    resave: false,
    saveUninitialized: false
}));
app.use(flash());

// Global variables for views
const sidebarMenu = require('./src/config/menu');
app.use((req, res, next) => {
    res.locals.success_msg = req.flash('success_msg');
    res.locals.error_msg = req.flash('error_msg');
    res.locals.error = req.flash('error');
    res.locals.user = req.session.user || null;
    res.locals.currentPath = req.originalUrl;
    res.locals.sidebarMenu = sidebarMenu;
    next();
});

// Routes
app.use('/auth', authRoutes);
app.use('/dashboard', dashboardRoutes);
app.use('/profile', profileRoutes);
app.use('/config', configRoutes);
app.use('/catalogue', catalogueRoutes);
app.use('/clients', clientRoutes);
app.use('/stock', stockRoutes);
app.use('/depenses', depenseRoutes);
app.use('/documents', documentRoutes);

// Redirect root to dashboard (which will redirect to login if not authenticated)
app.get('/', (req, res) => {
    res.redirect('/dashboard');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
