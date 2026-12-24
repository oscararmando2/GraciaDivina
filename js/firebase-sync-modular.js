/**
 * Gracia Divina POS - Firebase Realtime Database Sync (Modular SDK v12.7.0+)
 * Compatible con Windows 7, Mac y móviles
 * 
 * Note: Firebase API keys are designed to be public for client-side web apps.
 * Security is enforced through Firebase Security Rules, not API key secrecy.
 * See: https://firebase.google.com/docs/projects/api-keys
 */

// Debug configuration
const FIREBASE_DEBUG_MODE = false; // Set to false in production

// Debug logging utility for Firebase operations
const fbDebug = {
    log: (...args) => FIREBASE_DEBUG_MODE && console.log(...args),
    warn: (...args) => FIREBASE_DEBUG_MODE && console.warn(...args),
    error: (...args) => console.error(...args), // Always log errors
    info: (...args) => FIREBASE_DEBUG_MODE && console.info(...args)
};

// Firebase modules will be loaded from index.html
let firebaseApp = null;
let firebaseDb = null;
let firebaseAuth = null;
let isLoggedIn = false;
let syncInterval = null;
let currentUserId = null;

// Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyBagLJ4kGy9LepoGqUJ7mirAhC2uflaoAs",
    databaseURL: "https://gracia-divina-c70c6-default-rtdb.firebaseio.com",
    authDomain: "gracia-divina-c70c6.firebaseapp.com",
    projectId: "gracia-divina-c70c6"
};

// Constants
const SYNC_INTERVAL_MS = 10000;  // Sync every 10 seconds
const UI_RELOAD_DEBOUNCE_MS = 1000;  // Debounce UI reloads by 1 second
const RELOAD_DELAY_MS = 1500;  // Delay before reloading page after manual sync
const rootPath = 'graciadivina_ketzy2025';

// Collection mapping: local -> Firebase
const collectionMap = {
    'products': 'productos',
    'sales': 'ventas',
    'layaways': 'apartados',
    'owners': 'duenas',
    'settings': 'config'
};

// Track pending save operations to prevent duplicates
const pendingSaveOperations = {};

// ========================================
// UTILITY FUNCTIONS
// ========================================

/**
 * Normalize phone number for comparison
 */
function normalizePhone(phone) {
    if (!phone) return '';
    return phone.replace(/\s+/g, '').replace(/[^\d+]/g, '');
}

/**
 * Normalize name for comparison
 */
function normalizeName(name) {
    if (!name) return '';
    return name.trim().toLowerCase();
}

/**
 * Check if viewport is mobile size
 */
function isMobileViewport() {
    return window.innerWidth <= 768;
}

/**
 * Recalculate layaway totals from payments array
 */
function recalculateLayawayTotals(layaway) {
    if (!layaway) return layaway;
    
    const payments = Array.isArray(layaway.payments) ? layaway.payments : [];
    const totalPaid = payments.reduce((sum, p) => sum + (p && p.amount ? p.amount : 0), 0);
    const total = typeof layaway.total === 'number' ? layaway.total : 0;
    const pendingAmount = Math.max(0, total - totalPaid);
    
    layaway.totalPaid = totalPaid;
    layaway.pendingAmount = pendingAmount;
    
    return layaway;
}

// ========================================
// FIREBASE INITIALIZATION
// ========================================

/**
 * Initialize Firebase with modular SDK
 */
async function initFirebase() {
    try {
        // Wait for Firebase modules to be loaded
        if (!window.firebaseModulesReady) {
            await new Promise((resolve) => {
                window.addEventListener('firebaseModulesReady', resolve, { once: true });
            });
        }

        const modules = window.firebaseModules;
        if (!modules) {
            throw new Error('Firebase modules not available');
        }

        // Initialize Firebase app
        firebaseApp = modules.initializeApp(firebaseConfig);
        firebaseDb = modules.getDatabase(firebaseApp);
        firebaseAuth = modules.getAuth(firebaseApp);

        // Note: Realtime Database (not Firestore) has offline persistence enabled by default
        // There is no explicit API call needed - it works automatically
        fbDebug.log('✓ Firebase initialized successfully (modular SDK)');
        fbDebug.log('✓ Realtime Database offline persistence is enabled by default');
        
        return true;
    } catch (error) {
        fbDebug.error('✗ Error initializing Firebase:', error);
        updateConnectionStatus('offline', 'Error de conexión');
        showFirebaseWarning();
        return false;
    }
}

/**
 * Show warning banner when Firebase is unavailable
 */
function showFirebaseWarning() {
    if (document.getElementById('firebase-warning-banner')) return;
    
    const warningBanner = document.createElement('div');
    warningBanner.id = 'firebase-warning-banner';
    const topPosition = isMobileViewport() ? '56px' : '0';
    
    warningBanner.style.cssText = `position:fixed;top:${topPosition};left:0;right:0;z-index:10000;` +
        'background:linear-gradient(135deg,#f59e0b 0%,#d97706 100%);' +
        'color:white;padding:12px 20px;text-align:center;' +
        'box-shadow:0 2px 10px rgba(0,0,0,0.2);font-size:14px;' +
        'display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;';
    
    warningBanner.innerHTML = '⚠️ <span>Sincronización en la nube no disponible. Los datos solo se guardan localmente.</span> ' +
        '<button id="retry-firebase-btn" style="background:white;color:#d97706;border:none;' +
        'padding:6px 12px;border-radius:4px;cursor:pointer;font-weight:600;">Reintentar</button>';
    
    document.body.appendChild(warningBanner);
    
    document.getElementById('retry-firebase-btn').onclick = () => location.reload();
    
    window.addEventListener('resize', () => {
        warningBanner.style.top = isMobileViewport() ? '56px' : '0';
    });
}

/**
 * Update connection status indicator in UI
 */
function updateConnectionStatus(status, message) {
    const statusElement = document.getElementById('connection-status');
    if (statusElement) {
        const statusDot = statusElement.querySelector('.status-dot');
        const statusText = statusElement.querySelector('.status-text');
        
        if (statusDot) {
            statusDot.className = 'status-dot ' + status;
        }
        
        if (statusText) {
            statusText.textContent = message || (status === 'online' ? 'En línea' : 'Sin conexión');
        }
    }
}

// ========================================
// AUTHENTICATION
// ========================================

/**
 * Auto login with anonymous authentication
 */
async function autoLogin() {
    if (!firebaseAuth) {
        fbDebug.warn('Firebase Auth not available');
        return;
    }

    try {
        const modules = window.firebaseModules;
        const userCredential = await modules.signInAnonymously(firebaseAuth);
        currentUserId = userCredential.user.uid;
        isLoggedIn = true;
        
        fbDebug.log('✓ Anonymous login successful - User ID:', currentUserId);
        updateConnectionStatus('online', 'Conectado a la nube');
        
        // Hide warning banner if exists
        const warningBanner = document.getElementById('firebase-warning-banner');
        if (warningBanner) {
            warningBanner.style.display = 'none';
        }
        
        // Setup real-time listeners and connection monitoring
        setupRealtimeListeners();
        setupConnectionMonitoring();
        startAutoSync();
    } catch (error) {
        console.error('✗ Error in anonymous login:', error.message);
        updateConnectionStatus('offline', 'Error de autenticación');
        showFirebaseWarning();
    }
}

/**
 * Setup authentication state listener
 */
function setupAuthListener() {
    if (!firebaseAuth) return;
    
    const modules = window.firebaseModules;
    modules.onAuthStateChanged(firebaseAuth, (user) => {
        if (user) {
            currentUserId = user.uid;
            isLoggedIn = true;
            console.log('✓ User authenticated:', user.uid);
            setupRealtimeListeners();
            setupConnectionMonitoring();
            startAutoSync();
        } else {
            isLoggedIn = false;
            console.log('User signed out, attempting auto-login...');
            autoLogin();
        }
    });
}

// ========================================
// CONNECTION MONITORING
// ========================================

/**
 * Setup real-time connection monitoring
 */
function setupConnectionMonitoring() {
    if (!firebaseDb) return;
    
    const modules = window.firebaseModules;
    const connectedRef = modules.ref(firebaseDb, '.info/connected');
    
    modules.onValue(connectedRef, (snapshot) => {
        if (snapshot.val() === true) {
            console.log('✓ Connected to Firebase');
            updateConnectionStatus('online', 'En línea');
            
            // Upload pending local data when reconnecting
            uploadLocalData();
        } else {
            console.log('⚠ Disconnected from Firebase');
            updateConnectionStatus('offline', 'Sin conexión');
        }
    });
}

// ========================================
// FIREBASE PATH HELPERS
// ========================================

/**
 * Get full Firebase path for a collection
 */
function getFirebasePath(collection) {
    const firebaseName = collectionMap[collection] || collection;
    return `${rootPath}/${firebaseName}`;
}

// ========================================
// REAL-TIME LISTENERS
// ========================================

/**
 * Setup real-time listeners for all collections
 */
function setupRealtimeListeners() {
    if (!firebaseDb || !isLoggedIn) return;
    
    const modules = window.firebaseModules;
    const collections = ['productos', 'ventas', 'apartados', 'duenas', 'config'];
    
    collections.forEach((col) => {
        const collectionRef = modules.ref(firebaseDb, `${rootPath}/${col}`);
        
        modules.onValue(collectionRef, async (snapshot) => {
            const data = snapshot.val() || {};
            const clavesRemotas = Object.keys(data);

            fbDebug.log(`📡 Data received for ${col}:`, clavesRemotas.length, 'items');

            // Process each item
            clavesRemotas.forEach((key) => {
                handleRemoteData(col, key, data[key]);
            });

            // Lo que ya no está en Firebase también se va de aquí. Antes, si
            // alguien borraba un apartado en su teléfono, en los demás seguía
            // apareciendo: este listener solo miraba lo que existía, y con la
            // rama vacía ni siquiera entraba.
            await podarBorradosRemotos(col, clavesRemotas);

            // Reload UI for the affected collection
            reloadUIForCollection(col);
        }, (error) => {
            // Error handler for real-time listener failures
            fbDebug.error(`✗ Real-time listener error for ${col}:`, error);
            // Update connection status to show issue
            updateConnectionStatus(false);
        });
    });
    
    fbDebug.log('✓ Real-time listeners configured');
}

/**
 * Reload UI when data changes
 */
function reloadUIForCollection(collection) {
    // Prevent too frequent reloads
    if (window._uiReloadTimeout) {
        clearTimeout(window._uiReloadTimeout);
    }
    
    window._uiReloadTimeout = setTimeout(() => {
        switch (collection) {
            case 'productos':
                if (window.loadProducts && typeof window.loadProducts === 'function') {
                    window.loadProducts();
                }
                break;
            case 'apartados':
                if (window.loadLayaways && typeof window.loadLayaways === 'function') {
                    window.loadLayaways();
                }
                break;
            case 'ventas':
                if (window.loadSalesHistory && typeof window.loadSalesHistory === 'function') {
                    window.loadSalesHistory();
                }
                if (window.updateSalesSummary && typeof window.updateSalesSummary === 'function') {
                    window.updateSalesSummary();
                }
                break;
            case 'duenas':
                if (window.loadOwners && typeof window.loadOwners === 'function') {
                    window.loadOwners();
                }
                break;
            case 'config':
                if (window.loadSettings && typeof window.loadSettings === 'function') {
                    window.loadSettings();
                }
                break;
        }
    }, UI_RELOAD_DEBOUNCE_MS); // Use constant instead of magic number
}

/**
 * Handle remote data changes
 */
function handleRemoteData(collection, key, data) {
    if (!db || !db.isReady) return;
    
    let localCollection = null;
    for (const local in collectionMap) {
        if (collectionMap[local] === collection) {
            localCollection = local;
            break;
        }
    }
    
    if (!localCollection) return;
    
    saveToLocal(localCollection, key, data);
}

/**
 * Quita de la base local lo que ya no está en Firebase.
 *
 * Solo se aplica a los apartados: son los que se borran a mano y los que
 * se consultan desde varios teléfonos. Productos y ventas se dejan en paz
 * a propósito, para que un problema de lectura nunca pueda vaciar el
 * catálogo ni el historial.
 *
 * Firebase manda: lo que se borró allá se va de aquí. Pero un apartado
 * recién hecho en este equipo NO puede perderse, así que hay tres filtros.
 *
 * 1. Sin firebaseKey no se toca: todavía no sube.
 * 2. Pasado el primer vistazo, solo se borra una clave que ya se haya
 *    visto en Firebase antes. Si nunca apareció, puede ser que apenas se
 *    esté subiendo: no se toca. (El primer vistazo sí limpia los
 *    huérfanos; para eso está, para soltar lo borrado desde otro equipo.)
 * 3. Nada creado o modificado en los últimos minutos se toca, aunque
 *    cumpla lo demás. Es el margen para que una subida lenta termine.
 *
 * Sin el filtro 2 y 3 se perdían los apartados nuevos: se creaban, y el
 * aviso de Firebase llegaba antes de que la subida acabara.
 */
const GRACIA_MS = 5 * 60 * 1000;
let primerVistazo = true;
const clavesVistas = new Set();

function recienTocado(l) {
    const t = Date.parse(l.updatedAt || l.date || '') || 0;
    return t > 0 && (Date.now() - t) < GRACIA_MS;
}

async function podarBorradosRemotos(coleccionFirebase, clavesRemotas) {
    if (coleccionFirebase !== 'apartados') return;
    if (!db || !db.isReady) return;

    // Primero sube lo que este equipo tenga sin subir. Si se podara antes,
    // un apartado creado sin internet se perdería al reconectar.
    if (!subidaInicialLista) {
        for (let i = 0; i < 16 && !subidaInicialLista; i++) {
            await new Promise((r) => setTimeout(r, 500));
        }
        if (!subidaInicialLista) return;   // mejor no tocar nada
    }

    try {
        const locales = await db.getAllLayaways();
        const vivas = new Set(clavesRemotas);

        const sobran = locales.filter((l) => {
            if (!l.firebaseKey) return false;              // aún no sube
            if (vivas.has(l.firebaseKey)) return false;    // sigue en Firebase
            if (recienTocado(l)) return false;             // demasiado nuevo
            if (!primerVistazo && !clavesVistas.has(l.firebaseKey)) return false;
            return true;
        });

        clavesRemotas.forEach((k) => clavesVistas.add(k));
        primerVistazo = false;

        if (!sobran.length) return;

        for (const l of sobran) {
            await new Promise((resolve) => {
                const store = db.getStore('layaways', 'readwrite');
                const request = store.delete(l.id);
                request.onsuccess = () => resolve();
                request.onerror = () => resolve();
            });
        }
        fbDebug.log(`🧹 Apartados borrados en otro equipo: ${sobran.length}`);

        // Repintar. Sin esto la pantalla seguía mostrando los apartados y el
        // saldo viejo aunque ya no estuvieran en la base: ese era el motivo
        // de que pareciera que no se borraba nada.
        try {
            if (window.mApartados && typeof window.mApartados.recargar === 'function') {
                await window.mApartados.recargar();
            }
            if (typeof loadLayaways === 'function') await loadLayaways();
            if (typeof updateLayawayBadge === 'function') await updateLayawayBadge();
            if (typeof updateSalesSummary === 'function') await updateSalesSummary();
        } catch (e) { fbDebug.error('Error al repintar tras podar:', e); }
    } catch (error) {
        fbDebug.error('Error al podar apartados borrados:', error);
    }
}

/**
 * Handle remote deletions
 */
function handleRemoteDelete(collection, firebaseKey) {
    if (!db || !db.isReady) return;
    
    let localCollection = null;
    for (const local in collectionMap) {
        if (collectionMap[local] === collection) {
            localCollection = local;
            break;
        }
    }
    
    if (!localCollection) return;
    
    deleteFromLocal(localCollection, firebaseKey);
}

// ========================================
// LOCAL DATA OPERATIONS
// ========================================

/**
 * Save data to local IndexedDB
 */
async function saveToLocal(collection, firebaseKey, data) {
    if (!db || !db.isReady) return;
    
    try {
        const record = { ...data, firebaseKey };
        
        switch (collection) {
            case 'products':
                const products = await db.getAllProducts();
                const existingProduct = products.find(p => 
                    p.firebaseKey === firebaseKey ||
                    (p.sku && record.sku && p.sku === record.sku) ||
                    (p.name === record.name && p.price === record.price)
                );
                
                if (!existingProduct) {
                    await db.addProduct(record);
                } else if (!existingProduct.firebaseKey) {
                    existingProduct.firebaseKey = firebaseKey;
                    await db.updateProduct(existingProduct);
                }
                break;
                
            case 'sales':
                // Sync sales from Firebase to local
                const sales = await db.getAllSales();
                const existingSale = sales.find(s =>
                    s.firebaseKey === firebaseKey ||
                    (s.ticketNumber && record.ticketNumber && s.ticketNumber === record.ticketNumber)
                );
                
                if (!existingSale) {
                    // Add new sale from Firebase
                    const store = db.getStore('sales', 'readwrite');
                    await new Promise((resolve, reject) => {
                        const request = store.add(record);
                        request.onsuccess = () => resolve();
                        request.onerror = () => reject(request.error);
                    });
                } else if (!existingSale.firebaseKey) {
                    // Update existing sale to add firebaseKey
                    existingSale.firebaseKey = firebaseKey;
                    const store = db.getStore('sales', 'readwrite');
                    await new Promise((resolve, reject) => {
                        const request = store.put(existingSale);
                        request.onsuccess = () => resolve();
                        request.onerror = () => reject(request.error);
                    });
                }
                break;
                
            case 'layaways':
                const operationKey = 'layaway_' + firebaseKey;
                if (pendingSaveOperations[operationKey]) {
                    return;
                }
                pendingSaveOperations[operationKey] = true;
                
                const recalculatedRecord = recalculateLayawayTotals(record);
                
                const layaways = await db.getAllLayaways();
                const existingLayaway = layaways.find(l =>
                    l.firebaseKey === firebaseKey ||
                    (l.customerName && record.customerName &&
                     l.customerPhone && record.customerPhone &&
                     normalizeName(l.customerName) === normalizeName(record.customerName) &&
                     normalizePhone(l.customerPhone) === normalizePhone(record.customerPhone) &&
                     l.date && record.date &&
                     new Date(l.date).toDateString() === new Date(record.date).toDateString())
                );
                
                if (existingLayaway) {
                    if (!existingLayaway.firebaseKey) {
                        existingLayaway.firebaseKey = firebaseKey;
                    }
                    
                    let needsUpdate = false;
                    // ¿cuál de las dos copias es la más reciente?
                    let localEsMasNuevo = false;
                    if (record.updatedAt && existingLayaway.updatedAt) {
                        const remoteUpdated = new Date(record.updatedAt);
                        const localUpdated = new Date(existingLayaway.updatedAt);
                        if (!isNaN(remoteUpdated.getTime()) && !isNaN(localUpdated.getTime())) {
                            needsUpdate = remoteUpdated > localUpdated;
                            localEsMasNuevo = localUpdated > remoteUpdated;
                        }
                    } else if (record.updatedAt && !existingLayaway.updatedAt) {
                        needsUpdate = true;
                    } else if (!record.updatedAt && existingLayaway.updatedAt) {
                        localEsMasNuevo = true;
                    }

                    const difierenLosMontos =
                        record.totalPaid !== existingLayaway.totalPaid ||
                        record.pendingAmount !== existingLayaway.pendingAmount ||
                        record.status !== existingLayaway.status;

                    // Antes, cualquier diferencia de montos bajaba la copia de la nube
                    // aunque fuera MAS VIEJA: eso borraba un producto o un abono que
                    // se acababa de registrar aqui y que todavia no habia subido.
                    // Ahora la copia local mas reciente manda, y se sube para emparejar.
                    if (difierenLosMontos && !localEsMasNuevo) {
                        needsUpdate = true;
                    }
                    if (difierenLosMontos && localEsMasNuevo) {
                        try {
                            await window.firebaseSync.uploadSingle('layaways', existingLayaway);
                        } catch (e) {
                            console.warn('No se pudo subir la version local mas nueva:', e);
                        }
                    }
                    
                    if (needsUpdate) {
                        const updatedLayaway = {
                            ...recalculatedRecord,
                            id: existingLayaway.id,
                            firebaseKey
                        };
                        await db.updateLayaway(updatedLayaway);
                    } else if (!existingLayaway.firebaseKey || existingLayaway.firebaseKey !== firebaseKey) {
                        await db.updateLayaway(existingLayaway);
                    }
                } else {
                    const store = db.getStore('layaways', 'readwrite');
                    await new Promise((resolve, reject) => {
                        const request = store.add(recalculatedRecord);
                        request.onsuccess = () => resolve();
                        request.onerror = () => reject(request.error);
                    });
                }
                
                delete pendingSaveOperations[operationKey];
                break;
                
            case 'owners':
                if (data.name) {
                    const owners = await db.getAllOwners();
                    const exists = owners.find(o => o.name === data.name);
                    if (!exists) {
                        await db.addOwner(data.name);
                    }
                }
                break;
                
            case 'settings':
                if (data.value !== undefined) {
                    await db.saveSetting(firebaseKey, data.value);
                }
                break;
        }
    } catch (error) {
        fbDebug.error('Error saving to local:', error);
    }
}

/**
 * Delete data from local IndexedDB
 */
async function deleteFromLocal(collection, firebaseKey) {
    if (!db || !db.isReady) return;
    
    try {
        switch (collection) {
            case 'products':
                const products = await db.getAllProducts();
                const product = products.find(p => p.firebaseKey === firebaseKey);
                if (product && product.id) {
                    await db.deleteProduct(product.id);
                }
                break;
                
            case 'layaways':
                const layaways = await db.getAllLayaways();
                const layaway = layaways.find(l => l.firebaseKey === firebaseKey);
                if (layaway && layaway.id && layaway.status === 'pending') {
                    const store = db.getStore('layaways', 'readwrite');
                    await new Promise((resolve, reject) => {
                        const request = store.delete(layaway.id);
                        request.onsuccess = () => resolve();
                        request.onerror = () => reject(request.error);
                    });
                }
                break;
                
            case 'owners':
                const owners = await db.getAllOwners();
                const owner = owners.find(o => o.firebaseKey === firebaseKey);
                if (owner && owner.id) {
                    await db.deleteOwner(owner.id);
                }
                break;
        }
    } catch (error) {
        fbDebug.error('Error deleting from local:', error);
    }
}

// ========================================
// UPLOAD TO FIREBASE
// ========================================

/**
 * Upload local data to Firebase
 */
let subidaInicialLista = false;

async function uploadLocalData() {
    if (!firebaseDb || !isLoggedIn || !db || !db.isReady) return;
    
    const modules = window.firebaseModules;
    
    try {
        // Upload products
        const products = await db.getAllProducts();
        for (const product of products) {
            // Skip items that already have a firebaseKey (already in Firebase)
            if (product.firebaseKey) continue;
            
            // Only upload locally created items
            if (!product.id) continue;
            
            const key = 'local_' + product.id;
            const data = { ...product };
            delete data.id;
            data.updatedAt = data.updatedAt || new Date().toISOString();
            
            const productRef = modules.ref(firebaseDb, `${getFirebasePath('products')}/${key}`);
            await modules.set(productRef, data);
            
            // Update local item with firebaseKey
            product.firebaseKey = key;
            await db.updateProduct(product);
        }
        
        // Upload sales
        const sales = await db.getAllSales();
        for (const sale of sales) {
            // Skip items that already have a firebaseKey (already in Firebase)
            if (sale.firebaseKey) continue;
            
            // Only upload locally created items
            if (!sale.id) continue;
            
            const key = 'local_' + sale.id;
            const data = { ...sale };
            delete data.id;
            data.updatedAt = data.updatedAt || new Date().toISOString();
            
            const saleRef = modules.ref(firebaseDb, `${getFirebasePath('sales')}/${key}`);
            await modules.set(saleRef, data);
            
            // Update local item with firebaseKey to prevent re-upload
            sale.firebaseKey = key;
            await db.updateSale(sale);
        }
        
        // Upload layaways
        const layaways = await db.getAllLayaways();
        for (const layaway of layaways) {
            // Skip items that already have a firebaseKey (already in Firebase)
            if (layaway.firebaseKey) continue;
            
            // Only upload locally created items
            if (!layaway.id) continue;
            
            const key = 'local_' + layaway.id;
            const data = { ...layaway };
            delete data.id;
            data.updatedAt = new Date().toISOString();
            
            const layawayRef = modules.ref(firebaseDb, `${getFirebasePath('layaways')}/${key}`);
            await modules.set(layawayRef, data);
            
            // Update local item with firebaseKey
            layaway.firebaseKey = key;
            await db.updateLayaway(layaway);
        }
        
        // Upload owners
        const owners = await db.getAllOwners();
        for (const owner of owners) {
            // Skip items that already have a firebaseKey (already in Firebase)
            if (owner.firebaseKey) continue;
            
            // Only upload locally created items
            if (!owner.id) continue;
            
            const key = 'owner_' + owner.id;
            const data = { name: owner.name, updatedAt: new Date().toISOString() };
            
            const ownerRef = modules.ref(firebaseDb, `${getFirebasePath('owners')}/${key}`);
            await modules.set(ownerRef, data);
            
            // Update local item with firebaseKey to prevent re-upload
            owner.firebaseKey = key;
            await db.updateOwner(owner);
        }
        
        // Upload settings
        const settings = await db.getAllSettings();
        for (const [key, value] of Object.entries(settings)) {
            const data = { value, updatedAt: new Date().toISOString() };
            
            const settingRef = modules.ref(firebaseDb, `${getFirebasePath('settings')}/${key}`);
            await modules.set(settingRef, data);
        }
        
        fbDebug.log('✓ Local data uploaded to Firebase');
    } catch (error) {
        fbDebug.error('Error uploading local data:', error);
    }

    subidaInicialLista = true;
}

/**
 * Start auto-sync interval
 */
function startAutoSync() {
    if (syncInterval) clearInterval(syncInterval);
    
    syncInterval = setInterval(() => {
        if (isLoggedIn) {
            uploadLocalData();
        }
    }, SYNC_INTERVAL_MS);
    
    console.log('✓ Auto-sync started (every 10 seconds)');
}

// ========================================
// SYNC BUTTON
// ========================================

/**
 * Create floating sync button
 */
/* El botón flotante de sincronizar se quitó: solo subía y recargaba la
   página, lo mismo que recargar a mano, y tapaba los botones de abajo.
   La app ya sincroniza sola. */


// ========================================
// INITIALIZATION
// ========================================

/**
 * Initialize when DOM is ready
 */
document.addEventListener('DOMContentLoaded', () => {
    
    setTimeout(async () => {
        const initialized = await initFirebase();
        
        if (initialized) {
            setupAuthListener();
        }
    }, 2000);
});

// ========================================
// PUBLIC API
// ========================================

/**
 * API for app.js to use
 */
window.firebaseSync = {
    isUserAuthenticated: () => isLoggedIn,
    
    uploadSingle: async (collection, record) => {
        if (!firebaseDb || !isLoggedIn) {
            throw new Error('Firebase not available');
        }
        
        const modules = window.firebaseModules;
        const key = record.firebaseKey || ('local_' + record.id);
        const data = { ...record };
        delete data.id;
        data.updatedAt = data.updatedAt || new Date().toISOString();
        
        const recordRef = modules.ref(firebaseDb, `${getFirebasePath(collection)}/${key}`);
        await modules.set(recordRef, data);
        
        if (!record.firebaseKey && record.id) {
            record.firebaseKey = key;
            if (collection === 'layaways') {
                await db.updateLayaway(record);
            } else if (collection === 'products') {
                await db.updateProduct(record);
            }
        }
    },
    
    deleteSingle: async (collection, localId, firebaseKey) => {
        if (!firebaseDb || !isLoggedIn) {
            throw new Error('Firebase not available');
        }
        
        const modules = window.firebaseModules;
        const key = firebaseKey || ('local_' + localId);
        const recordRef = modules.ref(firebaseDb, `${getFirebasePath(collection)}/${key}`);
        
        await modules.remove(recordRef);
        console.log('Deleted from Firebase:', `${getFirebasePath(collection)}/${key}`);
    },
    
    /**
     * Add layaway payment using transaction to prevent overwrite conflicts
     */
    addLayawayPaymentTransaction: async (layawayId, amount, paymentMethod, localLayaway) => {
        if (!firebaseDb || !isLoggedIn) {
            throw new Error('Firebase not available');
        }
        
        // Validate required parameters
        if (!layawayId || !amount || !paymentMethod || !localLayaway) {
            throw new Error('Missing required parameters for layaway payment transaction');
        }
        
        // Validate amount is a positive number
        if (typeof amount !== 'number' || isNaN(amount) || amount <= 0) {
            throw new Error('Payment amount must be a positive number');
        }
        
        // Validate localLayaway has required fields
        if (!localLayaway.total || !Array.isArray(localLayaway.items) || !localLayaway.customerName) {
            throw new Error('Invalid layaway object - missing required fields');
        }
        
        const modules = window.firebaseModules;
        const key = localLayaway.firebaseKey || ('local_' + layawayId);
        const layawayRef = modules.ref(firebaseDb, `${getFirebasePath('layaways')}/${key}`);
        
        try {
            await modules.runTransaction(layawayRef, (currentData) => {
                if (currentData === null) {
                    // If layaway doesn't exist in Firebase, upload the local version
                    const data = { ...localLayaway };
                    delete data.id;
                    data.updatedAt = new Date().toISOString();
                    return data;
                }
                
                // Add new payment to existing payments array
                const payments = Array.isArray(currentData.payments) ? currentData.payments : [];
                const newPayment = {
                    amount,
                    paymentMethod,
                    date: new Date().toISOString()
                };
                payments.push(newPayment);
                
                // Recalculate totals
                // Note: Using reduce for currency - precision handled at display layer
                // All amounts stored as numbers, formatted only when displaying to user
                const totalPaid = payments.reduce((sum, p) => sum + (p?.amount || 0), 0);
                const total = typeof currentData.total === 'number' ? currentData.total : 0;
                const pendingAmount = Math.max(0, total - totalPaid);
                
                // Return updated data with new payment
                return {
                    ...currentData,
                    payments,
                    totalPaid,
                    pendingAmount,
                    updatedAt: new Date().toISOString()
                };
            });
            
            console.log('✓ Layaway payment added via transaction');
            return true;
        } catch (error) {
            console.error('✗ Transaction failed:', error);
            throw error;
        }
    },
    
    /**
     * Create sale using transaction to ensure atomic operation
     */
    createSaleTransaction: async (sale) => {
        if (!firebaseDb || !isLoggedIn) {
            throw new Error('Firebase not available');
        }
        
        const modules = window.firebaseModules;
        const key = sale.firebaseKey || ('local_' + sale.id);
        const saleRef = modules.ref(firebaseDb, `${getFirebasePath('sales')}/${key}`);
        
        try {
            await modules.runTransaction(saleRef, (currentData) => {
                if (currentData !== null) {
                    // Sale already exists, don't overwrite
                    return undefined; // Abort transaction
                }
                
                // Create new sale
                const data = { ...sale };
                delete data.id;
                data.updatedAt = new Date().toISOString();
                data.createdAt = data.createdAt || new Date().toISOString();
                
                return data;
            });
            
            console.log('✓ Sale created via transaction');
            return true;
        } catch (error) {
            console.error('✗ Sale transaction failed:', error);
            // This is expected if sale already exists
            return false;
        }
    }
};

/**
 * Manual sync function
 */
window.syncNow = () => {
    if (isLoggedIn) {
        uploadLocalData();
    }
};

/**
 * Diagnostic function
 */
window.diagnosticoFirebase = async () => {
    console.log('=== DIAGNÓSTICO DE FIREBASE (MODULAR SDK) ===');
    console.log('Firebase modules available:', !!window.firebaseModules);
    console.log('Firebase App initialized:', firebaseApp !== null);
    console.log('Firebase Database available:', firebaseDb !== null);
    console.log('Firebase Auth available:', firebaseAuth !== null);
    console.log('User authenticated:', isLoggedIn);
    console.log('User ID:', currentUserId);
    console.log('Root path in Firebase:', rootPath);
    
    if (isLoggedIn && firebaseDb) {
        const modules = window.firebaseModules;
        console.log('Reading layaways from Firebase...');
        try {
            const apartadosRef = modules.ref(firebaseDb, `${rootPath}/apartados`);
            const snapshot = await modules.get(apartadosRef);
            const data = snapshot.val();
            if (data) {
                const count = Object.keys(data).length;
                console.log('✓ Layaways found in Firebase:', count);
                console.log('Data:', data);
            } else {
                console.log('⚠ No layaways in Firebase');
            }
        } catch (error) {
            console.error('✗ Error reading from Firebase:', error);
        }
    } else {
        console.log('⚠ Cannot read from Firebase (not authenticated or not initialized)');
    }
    
    if (db && db.isReady) {
        try {
            const layaways = await db.getAllLayaways();
            console.log('✓ Local layaways in IndexedDB:', layaways.length);
            if (layaways.length > 0) {
                console.log('Layaway details:', layaways.map(l => ({
                    id: l.id,
                    customer: l.customerName,
                    phone: l.customerPhone,
                    total: l.total,
                    status: l.status,
                    firebaseKey: l.firebaseKey || 'no key'
                })));
            }
        } catch (error) {
            console.error('✗ Error reading IndexedDB:', error);
        }
    } else {
        console.log('⚠ IndexedDB not ready');
    }
    
    console.log('=== END OF DIAGNOSTIC ===');
    console.log('To run this again, type: diagnosticoFirebase()');
};
