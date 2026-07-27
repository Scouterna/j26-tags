import {
	Button,
	type ButtonProps,
	IconButton,
	type IconButtonProps,
} from "@mui/material";
import { createLink } from "@tanstack/react-router";
import { forwardRef } from "react";

/**
 * MUI's `component` prop and TanStack Router's typed `to`/`params`/`search`
 * don't compose — MUI erases the link props. `createLink` is the router's
 * supported way to wrap a custom anchor component while keeping route types, so
 * use these instead of `<Button component={Link}>`.
 */

const MuiButtonAnchor = forwardRef<HTMLAnchorElement, ButtonProps<"a">>(
	(props, ref) => <Button ref={ref} component="a" {...props} />,
);

const MuiIconButtonAnchor = forwardRef<HTMLAnchorElement, IconButtonProps<"a">>(
	(props, ref) => <IconButton ref={ref} component="a" {...props} />,
);

export const ButtonLink = createLink(MuiButtonAnchor);
export const IconButtonLink = createLink(MuiIconButtonAnchor);
