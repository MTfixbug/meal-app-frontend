// ===== CONFIGURATION =====
// 🚨 CRITICAL: MUST REPLACE WITH YOUR VERCEL BACKEND URL BEFORE DEPLOYMENT
// 📝 Step-by-step guide:
//    1. Deploy your backend to Vercel first
//    2. Copy the URL from Vercel dashboard (e.g., https://your-app-name.vercel.app)
//    3. Replace "YOUR_VERCEL_BACKEND_URL" below with your actual URL
//    4. Commit and push this change to GitHub Pages
const API_URL = "https://meal-app-backend-lac.vercel.app";
// ✅ Correct example: const API_URL = "https://meal-suggestion-api.vercel.app";
// ❌ Wrong: Don't include "/api" at the end - it's added automatically

// ===== GLOBAL STATE =====
let currentSuggestion = null;
let currentDietType = null;
let isLoading = false;

// LocalStorage keys
const STORAGE_KEY = 'recent_suggestions';
const MAX_RECENT_SUGGESTIONS = 3;

// ===== DOM ELEMENTS =====
const screens = {
    start: document.getElementById('screen-start'),
    suggestion: document.getElementById('screen-suggestion'),
    result: document.getElementById('screen-result')
};

const elements = {
    // Start screen
    btnMeat: document.getElementById('btn-meat'),
    btnVegetarian: document.getElementById('btn-vegetarian'),
    
    // Suggestion screen
    mainDishName: document.getElementById('main-dish-name'),
    sideDishContainer: document.getElementById('side-dish-container'),
    sideDishName: document.getElementById('side-dish-name'),
    btnConfirm: document.getElementById('btn-confirm'),
    btnChange: document.getElementById('btn-change'),
    btnBackToStart: document.getElementById('btn-back-to-start'),
    
    // Result screen
    mainRecipe: document.getElementById('main-recipe'),
    sideRecipe: document.getElementById('side-recipe'),
    mainRecipeName: document.getElementById('main-recipe-name'),
    sideRecipeName: document.getElementById('side-recipe-name'),
    mainIngredients: document.getElementById('main-ingredients'),
    sideIngredients: document.getElementById('side-ingredients'),
    mainInstructions: document.getElementById('main-instructions'),
    sideInstructions: document.getElementById('side-instructions'),
    btnCopyMain: document.getElementById('btn-copy-main'),
    btnCopySide: document.getElementById('btn-copy-side'),
    btnCopyAll: document.getElementById('btn-copy-all'),
    btnBackToSuggestion: document.getElementById('btn-back-to-suggestion'),
    
    // UI elements
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toast-message'),
    loadingOverlay: document.getElementById('loading-overlay'),
    errorModal: document.getElementById('error-modal'),
    errorMessage: document.getElementById('error-message'),
    btnCloseError: document.getElementById('btn-close-error')
};

// ===== UTILITY FUNCTIONS =====

/**
 * Show toast notification
 * @param {string} message - Message to display
 * @param {number} duration - Duration in milliseconds
 */
function showToast(message, duration = 3000) {
    elements.toastMessage.textContent = message;
    elements.toast.classList.add('show');
    
    setTimeout(() => {
        elements.toast.classList.remove('show');
    }, duration);
}

/**
 * Show error modal
 * @param {string} message - Error message to display
 */
function showError(message) {
    elements.errorMessage.textContent = message;
    elements.errorModal.style.display = 'flex';
}

/**
 * Hide error modal
 */
function hideError() {
    elements.errorModal.style.display = 'none';
}

/**
 * Show loading overlay
 */
function showLoading() {
    elements.loadingOverlay.style.display = 'flex';
    isLoading = true;
}

/**
 * Hide loading overlay
 */
function hideLoading() {
    elements.loadingOverlay.style.display = 'none';
    isLoading = false;
}

/**
 * Switch between screens with fade animation
 * @param {string} targetScreenId - ID of target screen
 */
function switchScreen(targetScreenId) {
    // Hide all screens
    Object.values(screens).forEach(screen => {
        screen.classList.remove('active');
    });
    
    // Show target screen after a short delay for smooth transition
    setTimeout(() => {
        const targetScreen = document.getElementById(targetScreenId);
        if (targetScreen) {
            targetScreen.classList.add('active');
        }
    }, 150);
}

/**
 * Get recent suggestions from localStorage
 * @returns {Array} Array of recent suggestion names
 */
function getRecentSuggestions() {
    try {
        const recent = localStorage.getItem(STORAGE_KEY);
        return recent ? JSON.parse(recent) : [];
    } catch (error) {
        console.error('Error reading recent suggestions:', error);
        return [];
    }
}

/**
 * Save suggestion to recent list
 * @param {string} dishName - Name of the dish to save
 */
function saveRecentSuggestion(dishName) {
    try {
        let recent = getRecentSuggestions();
        
        // Remove if already exists
        recent = recent.filter(name => name !== dishName);
        
        // Add to beginning
        recent.unshift(dishName);
        
        // Keep only last N suggestions
        recent = recent.slice(0, MAX_RECENT_SUGGESTIONS);
        
        localStorage.setItem(STORAGE_KEY, JSON.stringify(recent));
    } catch (error) {
        console.error('Error saving recent suggestion:', error);
    }
}

/**
 * Check if a dish was recently suggested
 * @param {string} dishName - Name of the dish to check
 * @returns {boolean} True if recently suggested
 */
function isRecentlySuggested(dishName) {
    const recent = getRecentSuggestions();
    return recent.includes(dishName);
}

/**
 * Copy text to clipboard
 * @param {string} text - Text to copy
 * @returns {Promise<boolean>} Success status
 */
async function copyToClipboard(text) {
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        } else {
            // Fallback for older browsers
            const textArea = document.createElement('textarea');
            textArea.value = text;
            textArea.style.position = 'fixed';
            textArea.style.opacity = '0';
            document.body.appendChild(textArea);
            textArea.select();
            const success = document.execCommand('copy');
            document.body.removeChild(textArea);
            return success;
        }
    } catch (error) {
        console.error('Error copying to clipboard:', error);
        return false;
    }
}

/**
 * Format dish recipe for copying
 * @param {Object} dish - Dish object with recipe details
 * @returns {string} Formatted recipe text
 */
function formatRecipeText(dish) {
    let text = `🍽️ ${dish.ten_mon}\n\n`;
    
    text += `🥬 Nguyên liệu:\n`;
    dish.nguyen_lieu.forEach((ingredient, index) => {
        text += `${index + 1}. ${ingredient}\n`;
    });
    
    text += `\n👨‍🍳 Cách làm:\n`;
    dish.cach_lam.forEach((step, index) => {
        text += `${index + 1}. ${step}\n`;
    });
    
    return text;
}

// ===== API FUNCTIONS =====

/**
 * Fetch meal suggestion from API
 * @param {string} dietType - Diet type ('man' or 'chay')
 * @returns {Promise<Object>} API response
 */
async function fetchMealSuggestion(dietType) {
    try {
        const response = await fetch(`${API_URL}/api/suggest-meal?diet_type=${dietType}`, {
            method: 'GET',
            headers: {
                'Accept': 'application/json',
                'Content-Type': 'application/json',
            },
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => null);
            let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
            
            // Handle different error response formats
            if (errorData?.detail) {
                if (typeof errorData.detail === 'string') {
                    errorMessage = errorData.detail;
                } else if (errorData.detail.message) {
                    errorMessage = errorData.detail.message;
                }
            }
            
            throw new Error(errorMessage);
        }

        const data = await response.json();
        return data;
    } catch (error) {
        console.error('API Error:', error);
        
        // Provide user-friendly error messages
        if (error.name === 'TypeError' && error.message.includes('fetch')) {
            throw new Error('Không thể kết nối đến server. Vui lòng kiểm tra kết nối mạng và thử lại.');
        } else if (error.message.includes('HTTP 400')) {
            throw new Error('Yêu cầu không hợp lệ. Vui lòng thử lại.');
        } else if (error.message.includes('HTTP 5')) {
            throw new Error('Server đang gặp sự cố. Vui lòng thử lại sau ít phút.');
        } else {
            throw new Error(error.message || 'Đã có lỗi xảy ra. Vui lòng thử lại.');
        }
    }
}

/**
 * Get meal suggestion with anti-repeat logic
 * @param {string} dietType - Diet type ('man' or 'chay')
 * @param {number} maxRetries - Maximum number of retries
 * @returns {Promise<Object>} Unique meal suggestion
 */
async function getMealSuggestionWithAntiRepeat(dietType, maxRetries = 5) {
    let retries = 0;
    
    while (retries < maxRetries) {
        const suggestion = await fetchMealSuggestion(dietType);
        
        // Check if main dish was recently suggested
        if (!isRecentlySuggested(suggestion.main_dish.ten_mon)) {
            return suggestion;
        }
        
        retries++;
        console.log(`Suggestion "${suggestion.main_dish.ten_mon}" was recently suggested. Retrying... (${retries}/${maxRetries})`);
        
        // If we've reached max retries, return the suggestion anyway
        if (retries >= maxRetries) {
            console.log('Max retries reached. Returning duplicate suggestion.');
            return suggestion;
        }
    }
}

// ===== UI FUNCTIONS =====

/**
 * Display suggestion on suggestion screen
 * @param {Object} suggestion - Meal suggestion data
 */
function displaySuggestion(suggestion) {
    // Display main dish
    elements.mainDishName.textContent = suggestion.main_dish.ten_mon;
    
    // Display side dish if exists (for meat meals)
    if (suggestion.side_dish) {
        elements.sideDishName.textContent = suggestion.side_dish.ten_mon;
        elements.sideDishContainer.style.display = 'flex';
    } else {
        elements.sideDishContainer.style.display = 'none';
    }
    
    // Store current suggestion
    currentSuggestion = suggestion;
}

/**
 * Display recipe details on result screen
 * @param {Object} suggestion - Meal suggestion data
 */
function displayRecipeDetails(suggestion) {
    // Display main dish recipe
    elements.mainRecipeName.textContent = suggestion.main_dish.ten_mon;
    
    // Clear and populate ingredients
    elements.mainIngredients.innerHTML = '';
    suggestion.main_dish.nguyen_lieu.forEach(ingredient => {
        const li = document.createElement('li');
        li.textContent = ingredient;
        elements.mainIngredients.appendChild(li);
    });
    
    // Clear and populate instructions
    elements.mainInstructions.innerHTML = '';
    suggestion.main_dish.cach_lam.forEach(instruction => {
        const li = document.createElement('li');
        li.textContent = instruction;
        elements.mainInstructions.appendChild(li);
    });
    
    // Handle side dish (for meat meals)
    if (suggestion.side_dish) {
        elements.sideRecipe.style.display = 'block';
        elements.sideRecipeName.textContent = suggestion.side_dish.ten_mon;
        
        // Clear and populate side dish ingredients
        elements.sideIngredients.innerHTML = '';
        suggestion.side_dish.nguyen_lieu.forEach(ingredient => {
            const li = document.createElement('li');
            li.textContent = ingredient;
            elements.sideIngredients.appendChild(li);
        });
        
        // Clear and populate side dish instructions
        elements.sideInstructions.innerHTML = '';
        suggestion.side_dish.cach_lam.forEach(instruction => {
            const li = document.createElement('li');
            li.textContent = instruction;
            elements.sideInstructions.appendChild(li);
        });
    } else {
        elements.sideRecipe.style.display = 'none';
    }
}

/**
 * Show loading spinner on button
 * @param {HTMLElement} button - Button element
 */
function showButtonLoading(button) {
    const spinner = button.querySelector('.loading-spinner');
    if (spinner) {
        spinner.style.display = 'inline-flex';
    }
    button.disabled = true;
}

/**
 * Hide loading spinner on button
 * @param {HTMLElement} button - Button element
 */
function hideButtonLoading(button) {
    const spinner = button.querySelector('.loading-spinner');
    if (spinner) {
        spinner.style.display = 'none';
    }
    button.disabled = false;
}

// ===== EVENT HANDLERS =====

/**
 * Handle diet type selection
 * @param {string} dietType - Selected diet type
 */
async function handleDietSelection(dietType) {
    if (isLoading) return;
    
    try {
        showLoading();
        currentDietType = dietType;
        
        // Get meal suggestion with anti-repeat logic
        const suggestion = await getMealSuggestionWithAntiRepeat(dietType);
        
        // Display suggestion
        displaySuggestion(suggestion);
        
        // Switch to suggestion screen
        switchScreen('screen-suggestion');
        
    } catch (error) {
        showError(error.message);
    } finally {
        hideLoading();
    }
}

/**
 * Handle suggestion confirmation
 */
function handleConfirmSuggestion() {
    if (!currentSuggestion) return;
    
    // Save to recent suggestions
    saveRecentSuggestion(currentSuggestion.main_dish.ten_mon);
    
    // Display recipe details
    displayRecipeDetails(currentSuggestion);
    
    // Switch to result screen
    switchScreen('screen-result');
}

/**
 * Handle suggestion change request
 */
async function handleChangeSuggestion() {
    if (isLoading || !currentDietType) return;
    
    try {
        showButtonLoading(elements.btnChange);
        
        // Get new suggestion
        const suggestion = await getMealSuggestionWithAntiRepeat(currentDietType);
        
        // Display new suggestion
        displaySuggestion(suggestion);
        
    } catch (error) {
        showError(error.message);
    } finally {
        hideButtonLoading(elements.btnChange);
    }
}

/**
 * Handle copy functionality
 * @param {string} type - Copy type ('main', 'side', 'all')
 */
async function handleCopy(type) {
    if (!currentSuggestion) return;
    
    let textToCopy = '';
    
    switch (type) {
        case 'main':
            textToCopy = formatRecipeText(currentSuggestion.main_dish);
            break;
        case 'side':
            if (currentSuggestion.side_dish) {
                textToCopy = formatRecipeText(currentSuggestion.side_dish);
            }
            break;
        case 'all':
            textToCopy = formatRecipeText(currentSuggestion.main_dish);
            if (currentSuggestion.side_dish) {
                textToCopy += '\n' + '='.repeat(40) + '\n\n';
                textToCopy += formatRecipeText(currentSuggestion.side_dish);
            }
            break;
    }
    
    if (textToCopy) {
        const success = await copyToClipboard(textToCopy);
        if (success) {
            showToast('Đã sao chép vào clipboard! 📋');
        } else {
            showToast('Không thể sao chép. Vui lòng thử lại.', 4000);
        }
    }
}

// ===== EVENT LISTENERS =====

// Start screen - Diet type selection
elements.btnMeat.addEventListener('click', () => handleDietSelection('man'));
elements.btnVegetarian.addEventListener('click', () => handleDietSelection('chay'));

// Suggestion screen
elements.btnConfirm.addEventListener('click', handleConfirmSuggestion);
elements.btnChange.addEventListener('click', handleChangeSuggestion);
elements.btnBackToStart.addEventListener('click', () => switchScreen('screen-start'));

// Result screen
elements.btnCopyMain.addEventListener('click', () => handleCopy('main'));
elements.btnCopySide.addEventListener('click', () => handleCopy('side'));
elements.btnCopyAll.addEventListener('click', () => handleCopy('all'));
elements.btnBackToSuggestion.addEventListener('click', () => switchScreen('screen-suggestion'));

// Error modal
elements.btnCloseError.addEventListener('click', hideError);
elements.errorModal.addEventListener('click', (e) => {
    if (e.target === elements.errorModal) {
        hideError();
    }
});

// Keyboard navigation
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (elements.errorModal.style.display === 'flex') {
            hideError();
        }
    }
});

// ===== INITIALIZATION =====

/**
 * Initialize the application
 */
function initializeApp() {
    // Check if API_URL is configured
    if (API_URL === "YOUR_VERCEL_BACKEND_URL") {
        console.warn('⚠️ API_URL is not configured. Please update the API_URL variable in script.js with your deployed Vercel backend URL.');
        showError('API chưa được cấu hình. Vui lòng cập nhật URL backend trong mã nguồn.');
        return;
    }
    
    // Show start screen
    switchScreen('screen-start');
    
    console.log('🚀 Meal Suggestion App initialized successfully!');
    console.log('📡 API URL:', API_URL);
    
    // Load recent suggestions for debugging
    const recent = getRecentSuggestions();
    if (recent.length > 0) {
        console.log('📝 Recent suggestions:', recent);
    }
}

// Start the app when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApp);
} else {
    initializeApp();
}