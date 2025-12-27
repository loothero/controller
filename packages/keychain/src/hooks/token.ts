import {
  ERC20Balance,
  useCountervalue,
  useCreditBalance,
  useERC20Balance,
  UseERC20BalanceResponse,
} from "@cartridge/ui/utils";
import {
  useBalanceQuery,
  useBalancesQuery,
} from "@cartridge/ui/utils/api/cartridge";
import makeBlockie from "ethereum-blockies-base64";
import { useAccount } from "./account";
import { useConnection } from "@/hooks/connection";
import { constants, getChecksumAddress } from "starknet";
import { useCallback, useEffect, useMemo, useState } from "react";
import { erc20Metadata } from "@cartridge/presets";
import { useUsername } from "./username";
import * as torii from "@dojoengine/torii-wasm";
import Voyager, { VoyagerBalancesResponse } from "@/helpers/voyager";

const CONTRACT_TYPES: torii.ContractType[] = ["ERC20"];

async function getToriiClient(project: string): Promise<torii.ToriiClient> {
  const url = `https://api.cartridge.gg/x/${project}/torii`;
  const client = await new torii.ToriiClient({
    toriiUrl: url,
    worldAddress: "0x0",
  });
  return client;
}

async function fetchContracts(
  client: torii.ToriiClient,
): Promise<torii.Contract[]> {
  return client.getContracts({
    contract_addresses: [],
    contract_types: CONTRACT_TYPES,
  });
}

const LIMIT = 1000;
export const TORII_MAINNET_TOKENS = "c7e-tokens-starknet";
export const TORII_SEPOLIA_TOKENS = "c7e-tokens-sepolia";

export type UseVoyagerBalancesResponse = {
  tokens: Token[];
  status: "success" | "error" | "idle" | "loading";
};

/**
 * Hook to fetch token balances from Voyager API
 * @param accountAddress - The account address to fetch balances for
 * @param apiKey - The Voyager API key
 * @returns Token balances from Voyager
 */
export function useVoyagerBalances(
  accountAddress?: string,
  apiKey?: string | null,
): UseVoyagerBalancesResponse {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [status, setStatus] = useState<
    "success" | "error" | "idle" | "loading"
  >("idle");

  const fetchBalances = useCallback(async () => {
    if (!accountAddress || !apiKey) {
      setStatus("idle");
      return;
    }

    setStatus("loading");
    try {
      const response: VoyagerBalancesResponse = await Voyager.fetchBalances(
        accountAddress,
        apiKey,
      );

      const mappedTokens: Token[] = (response.erc20TokenBalances || []).map(
        (balance) => {
          // Parse decimals - Voyager returns hex format (e.g., "0x6" -> 6)
          const decimalsStr = balance.decimals || "0x12";
          const decimals = decimalsStr.startsWith("0x")
            ? parseInt(decimalsStr, 16)
            : parseInt(decimalsStr, 10);

          // Parse amounts with fallback to 0 for invalid values
          const amount = parseFloat(balance.formattedBalance) || 0;
          const value = parseFloat(balance.usdBalance) || 0;

          return {
            balance: {
              amount,
              value,
              change: 0, // Voyager doesn't provide price change data
            },
            metadata: {
              name: balance.name || "Unknown",
              symbol: balance.symbol || "???",
              decimals: isNaN(decimals) ? 18 : decimals,
              address: getChecksumAddress(balance.address),
              image:
                balance.iconLogo ||
                makeBlockie(getChecksumAddress(balance.address)),
            },
          };
        },
      );

      setTokens(mappedTokens);
      setStatus("success");
    } catch (error) {
      console.error("Failed to fetch Voyager balances:", error);
      setStatus("error");
    }
  }, [accountAddress, apiKey]);

  useEffect(() => {
    fetchBalances();

    // Set up periodic refresh (every 30 seconds) to match other balance hooks
    if (accountAddress && apiKey) {
      const intervalId = setInterval(fetchBalances, 30000);
      return () => clearInterval(intervalId);
    }
  }, [fetchBalances, accountAddress, apiKey]);

  return { tokens, status };
}

export type Balance = {
  amount: number;
  value: number;
  change: number;
};

export type Metadata = {
  name: string;
  symbol: string;
  decimals: number;
  address: string;
  image: string | undefined;
};

export type Token = {
  balance: Balance;
  metadata: Metadata;
};

export type UseBalanceResponse = {
  token?: Token;
  status: "success" | "error" | "idle" | "loading";
};

export function useBalance({
  tokenAddress,
}: {
  tokenAddress?: string;
}): UseBalanceResponse {
  const account = useAccount();
  const address = account?.address || "";
  const { project } = useConnection();
  const [token, setToken] = useState<Token | undefined>(undefined);
  const { status } = useBalanceQuery(
    {
      projects: [project ?? ""],
      accountAddress: address,
      tokenAddress: tokenAddress ?? "",
    },
    {
      queryKey: ["balance"],
      enabled: !!project && !!address,
      onSuccess: ({ balance }) => {
        const { amount, value, meta } = balance;
        const { decimals, contractAddress, name, symbol, price, periodPrice } =
          meta;
        const previous = price !== 0 ? (value * periodPrice) / price : 0;
        const change = value - previous;
        const image =
          erc20Metadata.find(
            (m) =>
              getChecksumAddress(m.l2_token_address) ===
              getChecksumAddress(contractAddress),
          )?.logo_url || makeBlockie(getChecksumAddress(contractAddress));
        const token: Token = {
          balance: {
            amount: amount,
            value: value,
            change: change,
          },
          metadata: {
            address: contractAddress,
            name: name,
            symbol: symbol,
            image: image,
            decimals: decimals,
          },
        };
        setToken(token);
      },
    },
  );

  return { token, status };
}

export type UseBalancesResponse = {
  tokens: Token[];
  status: "success" | "error" | "idle" | "loading";
};

export function useBalances(accountAddress?: string): UseBalancesResponse {
  const account = useAccount();
  const connectedAddress = account?.address;
  const { project, chainId } = useConnection();
  const address = useMemo(
    () => accountAddress ?? connectedAddress,
    [accountAddress, connectedAddress],
  );

  const projects = useMemo(() => {
    return chainId === constants.StarknetChainId.SN_MAIN
      ? project
        ? [project, TORII_MAINNET_TOKENS]
        : [TORII_MAINNET_TOKENS]
      : chainId === constants.StarknetChainId.SN_SEPOLIA
        ? project
          ? [project, TORII_SEPOLIA_TOKENS]
          : [TORII_SEPOLIA_TOKENS]
        : project
          ? [project]
          : [];
  }, [project, chainId]);

  const { data, status } = useBalancesQuery(
    {
      accountAddress: address || "",
      projects: projects,
      limit: LIMIT,
    },
    {
      queryKey: ["balances", projects],
      enabled: projects.length > 0 && !!address,
    },
  );

  const tokens = useMemo(() => {
    const newTokens: { [key: string]: Token } = {};
    data?.balances?.edges?.forEach((e) => {
      const { amount, value, meta } = e.node;
      const { decimals, contractAddress, name, symbol, price, periodPrice } =
        meta;
      const previous = price !== 0 ? (value * periodPrice) / price : 0;
      const change = value - previous;
      const image =
        erc20Metadata.find(
          (m) =>
            getChecksumAddress(m.l2_token_address) ===
            getChecksumAddress(contractAddress),
        )?.logo_url || makeBlockie(getChecksumAddress(contractAddress));
      const token: Token = {
        balance: {
          amount: amount,
          value: value,
          change,
        },
        metadata: {
          name,
          symbol,
          decimals,
          address: contractAddress,
          image,
        },
      };
      newTokens[`${contractAddress}`] = token;
    });
    return Object.values(newTokens);
  }, [data]);

  return { tokens, status };
}

export type UseTokensResponse = {
  tokens: Token[];
  contracts: string[];
  credits: Token;
  status: "success" | "error" | "idle" | "loading";
};

export function useTokens(accountAddress?: string): UseTokensResponse {
  const {
    tokens: options,
    controller,
    tokenBalanceProvider,
    project,
  } = useConnection();
  const provider = controller?.provider;
  const account = useAccount();
  const address = account?.address || "";
  const [contracts, setContracts] = useState<string[]>([]);

  // Determine which provider to use
  const isVoyagerMode = tokenBalanceProvider?.type === "voyager";
  const isToriiMode = tokenBalanceProvider?.type === "torii";
  const voyagerApiKey = isVoyagerMode ? tokenBalanceProvider.apiKey : null;

  // Fetch token balances from Voyager API (only if in voyager mode)
  const { tokens: voyagerTokens, status: voyagerStatus } = useVoyagerBalances(
    accountAddress ?? address,
    voyagerApiKey,
  );

  // Fetch contracts from Torii (only if in torii mode)
  useEffect(() => {
    async function getContracts() {
      if (!isToriiMode || !project || !address) return;
      const client = await getToriiClient(project);
      const contracts = await fetchContracts(client);
      setContracts(
        contracts.map((c) => getChecksumAddress(c.contract_address)),
      );
    }
    getContracts();
  }, [isToriiMode, project, address]);

  // Fetch credits
  const { username } = useUsername({ address });
  const creditBalance = useCreditBalance({
    username,
    interval: 30000,
  });
  const credits: Token = useMemo(() => {
    return {
      balance: {
        amount: Number(creditBalance.balance.value) / 10 ** 6,
        value: 0,
        change: 0,
      },
      metadata: {
        name: "Credits",
        symbol: "Credits",
        decimals: 6,
        address: "credit",
        image: "https://static.cartridge.gg/presets/credit/icon.svg",
      },
    };
  }, [creditBalance]);

  // Get token data from torii (only if in torii mode)
  const { tokens: toriiTokens, status: toriiStatus } = useBalances(
    isToriiMode ? accountAddress : undefined,
  );

  // Get primary tokens from the selected provider
  const primaryTokens = isVoyagerMode ? voyagerTokens : toriiTokens;
  const primaryStatus = isVoyagerMode ? voyagerStatus : toriiStatus;

  // Get token data from rpc for tokens not covered by primary provider
  const contractAddresses = useMemo(() => {
    // Don't filter out tokens during loading to prevent empty arrays
    return [...(contracts || []), ...(options || [])]?.filter(
      (token) =>
        !primaryTokens.find(
          (t) => BigInt(t.metadata.address || "0x0") === BigInt(token),
        ),
    );
  }, [options, primaryTokens, contracts]);

  const { data: rpcData }: UseERC20BalanceResponse = useERC20Balance({
    address: accountAddress ?? address,
    contractAddress: contractAddresses,
    provider,
    interval: 30000,
  });

  // Get tokens list from rpc that are not in primary provider
  const tokenData = useMemo(
    () =>
      rpcData
        .filter(
          (token) =>
            !primaryTokens.find(
              (t) =>
                BigInt(t.metadata.address || "0x0") ===
                BigInt(token.meta.address),
            ),
        )
        .map((token) => ({
          balance: `${Number(token.balance.value) / Math.pow(10, token.meta.decimals)}`,
          address: token.meta.address,
        })),
    [rpcData, primaryTokens],
  );

  // Get prices for filtered tokens
  const { countervalues } = useCountervalue(
    {
      tokens: tokenData,
    },
    { enabled: true },
  );

  // Merge data from primary provider and RPC fallback
  const tokens = useMemo(() => {
    const newData: UseBalancesResponse = { tokens: [], status: "success" };
    // Use a map to track tokens by their normalized address
    const tokenMap: Record<string, Token> = {};

    // Process tokens from primary provider first (Voyager or Torii)
    primaryTokens.forEach((token) => {
      const normalizedAddress = BigInt(
        token.metadata.address || "0x0",
      ).toString();
      tokenMap[normalizedAddress] = token;
    });

    // Process tokens from rpcData (fallback for tokens not in primary provider)
    rpcData.forEach((token: ERC20Balance) => {
      const contractAddress = token.meta.address;
      // Normalize the address by converting to BigInt and back to string
      const normalizedAddress = BigInt(contractAddress).toString();

      // Skip if we already have this token from primary provider
      if (tokenMap[normalizedAddress]) return;

      const value = countervalues.find(
        (v) => BigInt(v?.address || "0x0") === BigInt(contractAddress),
      );
      const change = value ? value.current.value - value.period.value : 0;
      const image =
        erc20Metadata.find(
          (m) =>
            getChecksumAddress(m.l2_token_address) ===
            getChecksumAddress(contractAddress),
        )?.logo_url || makeBlockie(getChecksumAddress(contractAddress));
      tokenMap[normalizedAddress] = {
        balance: {
          amount: Number(token.balance.value) / 10 ** token.meta.decimals,
          value: value?.current.value || 0,
          change,
        },
        metadata: {
          name: token.meta.name,
          symbol: token.meta.symbol,
          decimals: token.meta.decimals,
          address: getChecksumAddress(contractAddress),
          image: image,
        },
      };
    });

    // Convert the map back to an array
    newData.tokens = Object.values(tokenMap);
    return newData;
  }, [rpcData, primaryTokens, countervalues]);

  // Determine combined status based on actual data availability
  const combinedStatus = useMemo(() => {
    // If primary provider is still loading on initial mount, show loading
    if (
      primaryStatus === "loading" &&
      primaryTokens.length === 0 &&
      rpcData.length === 0
    ) {
      return "loading";
    }
    // If primary provider had an error, return error
    if (primaryStatus === "error") {
      return "error";
    }
    // Otherwise we have successfully loaded (even if empty)
    return "success";
  }, [primaryStatus, primaryTokens.length, rpcData.length]);

  return { tokens: tokens.tokens, credits, contracts, status: combinedStatus };
}

export type UseTokenResponse = UseBalanceResponse;

export function useToken({
  tokenAddress,
  accountAddress,
}: {
  accountAddress?: string;
  tokenAddress: string;
}): UseTokenResponse {
  const { tokens, status } = useTokens(accountAddress);
  return {
    token: tokens.find(
      (token) =>
        getChecksumAddress(token.metadata.address || "0x0") ===
        getChecksumAddress(tokenAddress),
    ),
    status,
  };
}
