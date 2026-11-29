import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  user: null,
  token: null,
  isAuthenticated: false,
  isFirst: false,
};

export const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    signUpSuccess: (state, action) => {
      state.user = action.payload.user;
      state.token = action.payload.token;
      state.isAuthenticated = false;
      state.isFirst = true;
    },
    signInSuccess: (state, action) => {
      state.user = action.payload.user;
      state.token = action.payload.token;
      state.isAuthenticated = true;
    },
    // 토큰 갱신: 토큰만 바꾼다. 로그인 상태(isAuthenticated·isFirst)는 그대로 둔다
    // (가입 직후 온보딩 중에 갱신돼도 온보딩을 건너뛰지 않게)
    tokenRefreshed: (state, action) => {
      state.token = action.payload.token;
    },
    registerSuccess: (state, action) => {
      state.user = action.payload.user;
    },
    onboardingSuccess: (state) => {
      state.isFirst = false;
      state.isAuthenticated = true;
    },
    logout: (state, action) => {
      state.user = null;
      state.token = null;
      state.isAuthenticated = false;
      state.isFirst = false;
    },
  },
});

export const {
  signUpSuccess,
  signInSuccess,
  tokenRefreshed,
  logout,
  registerSuccess,
  onboardingSuccess,
} = authSlice.actions;
export default authSlice.reducer;
