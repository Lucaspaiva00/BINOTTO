import { Dispatch, SetStateAction, useContext, useEffect, createContext, useState } from "react";
import i18n from "@/i18n";
import AuthService from "../services/AuthService";
import SecureStorageService from "../services/SecureStorageService";
import { api, setUnauthorizedHandler } from "@/services/Api";
import { AuthResponse, User } from "@/types/auth";
import { Platform } from "react-native";
import { getPushToken } from "@/services/NotificationService";
import { SocialLoginRequest, SocialLoginResponse } from "@/types/social";

type TAuthContextData = {
	authData?: User | null;
	setAuthData?: Dispatch<SetStateAction<any | null>>;
	signIn: (login: string, senha: string, idioma: string, workshopLogin?: boolean) => Promise<AuthResponse>;
	signInSocial: (payload: SocialLoginRequest, workshopLogin?: boolean) => Promise<SocialLoginResponse>;
	authenticatedWithoutSignIn: (data: any) => Promise<void>;
	signOut: () => Promise<void>;
	authToken: string | null;
	loading: boolean;
};

function validateWorkshopLogin(user: User, workshopLogin: boolean) {
	if (!workshopLogin) return;
	if (user.profile !== "OFICINA") {
		throw new WorkshopLoginError(i18n.t("loginScreen.workshopAccountRequired"));
	}
	if (user.profileId == null) {
		throw new WorkshopLoginError(i18n.t("loginScreen.workshopLinkMissing"));
	}
}

export class WorkshopLoginError extends Error {}

type TProps = {
	children: React.ReactNode;
};

export const AuthContext = createContext<TAuthContextData>({} as TAuthContextData);

export const AuthProvider: React.FC<TProps> = ({ children }) => {
	const [authData, setAuthData] = useState<User | null>(null);
	const [authToken, setAuthToken] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);

	async function loadStorageData() {
		try {
			setLoading(true);

			const token = await SecureStorageService.getToken();
			const user = await SecureStorageService.getUser();

			if (token && user) {
				api.defaults.headers.common["X-Binotto-Perfil"] = user.profile;
				setAuthToken(token);
				setAuthData(user);
			} else {
				await SecureStorageService.clear();
			}
		} catch (error) {
			
		} finally {
			setLoading(false);
		}
	}

	async function signIn(login: string, senha: string, idioma: string, workshopLogin = false) : Promise<AuthResponse>{
		try {
			const pushToken = await getPushToken();

			const data = await AuthService.signIn(login, senha, idioma, pushToken, Platform.OS);

			if (data.status === "PRE_REGISTRATION") {
				return data;
			}

			if (data.status === "AUTHENTICATED") {
				validateWorkshopLogin(data.user, workshopLogin);
				await SecureStorageService.setToken(data.access_token);
				await SecureStorageService.setUser(data.user);

				api.defaults.headers.common["X-Binotto-Perfil"] = data.user.profile;
			setAuthToken(data.access_token);
				setAuthData(data.user);
			}

			return data;
		} catch (error) {
			throw error;
		}
	}

	async function signInSocial(payload: SocialLoginRequest, workshopLogin = false) : Promise<SocialLoginResponse>{
		try {
			const data = await AuthService.signInSocial(payload);

			if (data.status === "PRE_REGISTRATION_SOCIAL") {
				return data;
			}

			if (data.status === "AUTHENTICATED") {
				validateWorkshopLogin(data.user, workshopLogin);
				await SecureStorageService.setToken(data.access_token);
				await SecureStorageService.setUser(data.user);

				api.defaults.headers.common["X-Binotto-Perfil"] = data.user.profile;
			setAuthToken(data.access_token);
				setAuthData(data.user);
			}

			return data;
		} catch (error) {
			throw error;
		}
	}

	async function authenticatedWithoutSignIn(data: any){
		try {
			await SecureStorageService.setToken(data.access_token);
			await SecureStorageService.setUser(data.user);
			api.defaults.headers.common["X-Binotto-Perfil"] = data.user.profile;
			setAuthToken(data.access_token);
			setAuthData(data.user);
		} catch (error) {
			throw error;
		}
	}

	async function signOut() {
		try {
			setLoading(true);

			await AuthService.logout();
		} catch (error) {
		} finally {
			await clearSession();
			setLoading(false);
		}
	}

	async function forceSignOut() {
		await clearSession();
	}

	async function clearSession() {
		await SecureStorageService.clear();

		setAuthData(null);
		delete api.defaults.headers.common["X-Binotto-Perfil"];
		setAuthToken(null);
	}

	useEffect(() => {
		loadStorageData();
	}, []);

	useEffect(() => {
		setUnauthorizedHandler(forceSignOut);
	}, []);

	return (
		<AuthContext.Provider
			value={{
				authData,
				signIn,
				signInSocial,
				authenticatedWithoutSignIn,
				signOut,
				authToken,
				setAuthData,
				loading,
			}}
		>
			{children}
		</AuthContext.Provider>
	);
};

export function useAuth() {
	return useContext(AuthContext);
}
