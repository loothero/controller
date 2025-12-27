/**
 * Voyager API module - Helper functions for fetching token balances from Voyager API
 */

const VOYAGER_API_BASE_URL = "https://api.voyager.online/beta";

/**
 * Response type for a single ERC20 token balance from Voyager API
 */
export type VoyagerTokenBalance = {
  name: string;
  address: string;
  balance: string;
  usdBalance: string;
  usdFormattedBalance: string;
  decimals: string;
  symbol: string;
  formattedBalance: string;
  iconLogo: string;
  isVerified: boolean;
};

/**
 * Response type for the Voyager token balances endpoint
 */
export type VoyagerBalancesResponse = {
  erc20TokenBalances: VoyagerTokenBalance[];
  verfiedTokensCount: number;
  totalTokensCount: number;
  totalUsdValue: string;
};

/**
 * Error response from Voyager API
 */
export type VoyagerErrorResponse = {
  error: string;
};

/**
 * Voyager module - Helper functions for interacting with the Voyager API
 */
export default {
  /**
   * Fetch token balances for a contract address from Voyager API
   * @param contractAddress - The contract address to fetch balances for
   * @param apiKey - The Voyager API key
   * @returns Promise resolving to the token balances response
   */
  async fetchBalances(
    contractAddress: string,
    apiKey: string,
  ): Promise<VoyagerBalancesResponse> {
    const url = `${VOYAGER_API_BASE_URL}/contracts/${contractAddress}/token-balances`;

    const response = await fetch(url, {
      method: "GET",
      headers: {
        "x-api-key": apiKey,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      if (response.status === 400) {
        const errorData = (await response.json()) as VoyagerErrorResponse;
        throw new Error(errorData.error || "Invalid contract address format");
      }
      if (response.status === 404) {
        const errorData = (await response.json()) as VoyagerErrorResponse;
        throw new Error(errorData.error || "Contract not found");
      }
      throw new Error(`Voyager API error: ${response.status}`);
    }

    const data = (await response.json()) as VoyagerBalancesResponse;
    return data;
  },
};
