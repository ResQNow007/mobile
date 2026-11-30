import Toast from "react-native-toast-message";

export default class ToastService {

    static success(message: string) {
        Toast.show({
            type: "success",
            text1: message,
        });
    }

    static error(message: string) {
        Toast.show({
            type: "error",
            text1: message,
        });
    }

    static info(message: string) {
        Toast.show({
            type: "info",
            text1: message,
        });
    }
}