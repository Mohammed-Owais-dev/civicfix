const initialState = {
  user: null,         // Supabase profile row { id, full_name, email, role, department_id, preferred_lang }
  lang: localStorage.getItem("civicfix_lang") || "en",
  theme: localStorage.getItem("civicfix_theme") || "light",
  route: "/",
  filters: {
    status: "all",
    category: "all",
    search: "",
  },
  issues: [],
  departments: [],
};

let state = { ...initialState };
const listeners = new Set();

export function getState() {
  return state;
}

export function setState(partial) {
  state = { ...state, ...partial };
  listeners.forEach((fn) => fn(state));
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}