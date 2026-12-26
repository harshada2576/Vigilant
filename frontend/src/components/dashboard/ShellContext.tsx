import * as React from "react";

interface ShellActions {
  openNewMessage: (query?: string) => void;
  openNewRoom: () => void;
}

export const ShellContext = React.createContext<ShellActions>({
  openNewMessage: () => {},
  openNewRoom: () => {},
});
