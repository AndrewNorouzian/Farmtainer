// Adapted from the shadcn/ui New York button (MIT).
import type {ComponentProps} from 'react'
import {Slot} from '@radix-ui/react-slot'
import {cva,type VariantProps} from 'class-variance-authority'
import {clsx} from 'clsx'
import {twMerge} from 'tailwind-merge'

const variants=cva('button transition-colors disabled:pointer-events-none',{
  variants:{variant:{default:'primary',outline:'secondary'}},
  defaultVariants:{variant:'outline'}
})
type Props=ComponentProps<'button'> & VariantProps<typeof variants> & {asChild?:boolean}
export function Button({asChild,variant,className,...props}:Props){
  const Component=asChild?Slot:'button'
  return <Component data-slot="button" className={twMerge(clsx(variants({variant}),className))} {...props}/>
}
