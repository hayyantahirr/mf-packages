import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";

// Calls the internal Next.js API route so the currency API key stays on the server.
export const fetchExchangeRates = createAsyncThunk(
  "currency/fetchRates",
  async (_, { rejectWithValue }) => {
    try {
      const response = await axios.get("/api/currency");
      return response.data.conversion_rates;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.error || error.message,
      );
    }
  }
);

const currencySlice = createSlice({
  name: "currency",
  initialState: {
    selectedCurrency: "PKR",
    exchangeRates: { PKR: 1 },
    lastUpdated: null,
    status: "idle", // 'idle' | 'loading' | 'succeeded' | 'failed'
    error: null,
  },
  reducers: {
    setCurrency: (state, action) => {
      state.selectedCurrency = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchExchangeRates.pending, (state) => {
        state.status = "loading";
      })
      .addCase(fetchExchangeRates.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.exchangeRates = action.payload;
        state.lastUpdated = Date.now();
      })
      .addCase(fetchExchangeRates.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload;
      });
  },
});

export const { setCurrency } = currencySlice.actions;
export default currencySlice.reducer;
