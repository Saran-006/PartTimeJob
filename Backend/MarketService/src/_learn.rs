pub trait Tester {}

impl<A, B> Tester for fn(A, B) {} 
